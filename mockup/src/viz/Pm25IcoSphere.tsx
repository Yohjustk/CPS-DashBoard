import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useNow } from '../hooks/useNow'
import { setPm25ManualValue, usePm25Debug } from '../hooks/usePm25Debug'
import {
  PM25_LIMIT,
  PM25_MIN,
  PM25_WARNING,
  pm25ForTime,
  pm25HistoryForTime,
  pm25VertexValue,
} from '../model/pm25Series'
import { Pm25FlowParticles } from './Pm25FlowParticles'
import { Pm25HistoryChart } from './Pm25HistoryChart'
import { SceneShell } from './SceneShell'

const MIN_ICO_DETAIL = 0
const MAX_ICO_DETAIL = 7
const RADIUS_MIN = 1.3
const RADIUS_MAX = 2.2
const DANGER_COLOR = '#ff3b30'
const ICO_ROTATION_SPEED = 0.26
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

type Direction = [number, number, number]

type IcoTopology = {
  directions: Direction[]
  edges: Array<[number, number]>
}

function buildIcoTopology(detail: number): IcoTopology {
  const source = new THREE.IcosahedronGeometry(1, detail)
  const position = source.getAttribute('position')
  const directions: Direction[] = []
  const lookup = new Map<string, number>()
  const triangleIndices: number[] = []

  for (let i = 0; i < position.count; i += 1) {
    const vector = new THREE.Vector3(
      position.getX(i),
      position.getY(i),
      position.getZ(i),
    ).normalize()
    const key = `${vector.x.toFixed(4)},${vector.y.toFixed(4)},${vector.z.toFixed(4)}`
    let index = lookup.get(key)
    if (index === undefined) {
      index = directions.length
      lookup.set(key, index)
      directions.push([vector.x, vector.y, vector.z])
    }
    triangleIndices.push(index)
  }

  const edgeKeys = new Set<string>()
  const edges: Array<[number, number]> = []
  for (let t = 0; t < triangleIndices.length; t += 3) {
    const triangle = [
      triangleIndices[t],
      triangleIndices[t + 1],
      triangleIndices[t + 2],
    ]
    for (let e = 0; e < 3; e += 1) {
      let a = triangle[e]
      let b = triangle[(e + 1) % 3]
      if (a === b) continue
      if (a > b) [a, b] = [b, a]
      const edgeKey = `${a}:${b}`
      if (!edgeKeys.has(edgeKey)) {
        edgeKeys.add(edgeKey)
        edges.push([a, b])
      }
    }
  }

  source.dispose()
  return { directions, edges }
}

const topologyCache = new Map<number, IcoTopology>()

function getIcoTopology(detail: number): IcoTopology {
  const cached = topologyCache.get(detail)
  if (cached) return cached
  const topology = buildIcoTopology(detail)
  topologyCache.set(detail, topology)
  return topology
}

function sanitizeRatio(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function detailForConcentration(ratio: number): number {
  return Math.min(
    MAX_ICO_DETAIL,
    Math.max(
      MIN_ICO_DETAIL,
      MIN_ICO_DETAIL +
        Math.round(ratio * (MAX_ICO_DETAIL - MIN_ICO_DETAIL)),
    ),
  )
}

function radiusForConcentration(ratio: number): number {
  return RADIUS_MIN + (RADIUS_MAX - RADIUS_MIN) * ratio
}

type BuiltPm25Geometry = {
  points: THREE.BufferGeometry
  wire: THREE.BufferGeometry
  wireOpacity: number
  occluderRadius: number
}

function buildPm25Geometry(baseValue: number): BuiltPm25Geometry {
  const baseRatio = sanitizeRatio(baseValue / PM25_LIMIT)
  const topology = getIcoTopology(detailForConcentration(baseRatio))
  const radius = radiusForConcentration(baseRatio)
  const { directions, edges } = topology
  const positions = new Float32Array(directions.length * 3)
  const sizes = new Float32Array(directions.length)
  const opacities = new Float32Array(directions.length)

  directions.forEach((direction, index) => {
    const value = pm25VertexValue(direction, baseValue)
    const ratio = sanitizeRatio(value / PM25_LIMIT)
    positions[index * 3] = direction[0] * radius
    positions[index * 3 + 1] = direction[1] * radius
    positions[index * 3 + 2] = direction[2] * radius
    sizes[index] = 0.06 + 0.06 * Math.pow(ratio, 0.85)
    opacities[index] = 0.4 + 0.55 * Math.pow(ratio, 0.75)
  })

  const points = new THREE.BufferGeometry()
  points.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  points.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  points.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1))

  const wirePositions = new Float32Array(edges.length * 6)
  edges.forEach(([a, b], index) => {
    wirePositions[index * 6] = positions[a * 3]
    wirePositions[index * 6 + 1] = positions[a * 3 + 1]
    wirePositions[index * 6 + 2] = positions[a * 3 + 2]
    wirePositions[index * 6 + 3] = positions[b * 3]
    wirePositions[index * 6 + 4] = positions[b * 3 + 1]
    wirePositions[index * 6 + 5] = positions[b * 3 + 2]
  })
  const wire = new THREE.BufferGeometry()
  wire.setAttribute('position', new THREE.BufferAttribute(wirePositions, 3))

  const wireOpacity = 0.12 + 0.84 * Math.pow(baseRatio, 1.65)
  return { points, wire, wireOpacity, occluderRadius: radius * 0.955 }
}

const POINT_VERTEX_SHADER = `
  uniform float uPixelHeight;
  uniform float uDangerPulse;
  attribute float aSize;
  attribute float aOpacity;
  varying float vOpacity;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float pointSize =
      aSize * uPixelHeight * projectionMatrix[1][1] / max(0.001, -mvPosition.z) * 0.5;
    gl_PointSize = clamp(pointSize * (1.0 + 0.16 * uDangerPulse), 1.0, 64.0);
    vOpacity = aOpacity;
  }
`

const POINT_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uDangerPulse;
  varying float vOpacity;

  void main() {
    float distanceToCenter = length(gl_PointCoord - vec2(0.5));
    float alpha = 1.0 - smoothstep(0.40, 0.5, distanceToCenter);
    if (alpha <= 0.001) discard;
    gl_FragColor = vec4(
      uColor,
      alpha * vOpacity * (1.0 - 0.16 * uDangerPulse)
    );
  }
`

type IcoPointsProps = {
  geometry: THREE.BufferGeometry
  material: THREE.ShaderMaterial
}

function IcoPoints({ geometry, material }: IcoPointsProps) {
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)

  useEffect(() => {
    material.uniforms.uPixelHeight.value = size.height * dpr
  }, [material, size.height, dpr])

  return (
    <points
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={2}
    />
  )
}

type Pm25DangerAnimatorProps = {
  danger: boolean
  material: THREE.ShaderMaterial
  wireRef: RefObject<THREE.LineSegments | null>
  wireOpacity: number
}

function Pm25DangerAnimator({
  danger,
  material,
  wireRef,
  wireOpacity,
}: Pm25DangerAnimatorProps) {
  const reducedMotionQuery = useMemo(
    () =>
      typeof window !== 'undefined'
        ? window.matchMedia(REDUCED_MOTION_QUERY)
        : null,
    [],
  )

  useFrame(({ clock }) => {
    const reducedMotion = reducedMotionQuery?.matches ?? false
    const wave =
      danger && !reducedMotion
        ? 0.5 + 0.5 * Math.sin(clock.elapsedTime * 5.7)
        : 0
    material.uniforms.uDangerPulse.value = wave
    const wireMaterial = wireRef.current?.material as
      | THREE.LineBasicMaterial
      | undefined
    if (wireMaterial) {
      wireMaterial.opacity =
        danger && !reducedMotion
          ? wireOpacity * (0.58 + 0.42 * wave)
          : wireOpacity
    }
  })
  return null
}

type Pm25IcoRotatorProps = {
  groupRef: RefObject<THREE.Group | null>
}

function Pm25IcoRotator({ groupRef }: Pm25IcoRotatorProps) {
  const reducedMotionQuery = useMemo(
    () =>
      typeof window !== 'undefined'
        ? window.matchMedia(REDUCED_MOTION_QUERY)
        : null,
    [],
  )

  useFrame((_, delta) => {
    if (reducedMotionQuery?.matches) return
    const group = groupRef.current
    if (!group) return
    group.rotation.y =
      (group.rotation.y + delta * ICO_ROTATION_SPEED) % (Math.PI * 2)
  })
  return null
}

export function Pm25IcoSphere() {
  const now = useNow(1000)
  const debug = usePm25Debug()
  const icoRef = useRef<THREE.Group>(null)
  const wireRef = useRef<THREE.LineSegments>(null)
  const liveValue = pm25ForTime(now)
  const value =
    debug.enabled && debug.manualValue !== null ? debug.manualValue : liveValue
  const displayValue = value.toFixed(1)
  const numericValue = Number(displayValue)
  const alertState =
    numericValue >= PM25_LIMIT
      ? 'danger'
      : numericValue >= PM25_WARNING
        ? 'caution'
        : 'normal'
  const isDanger = alertState === 'danger'
  const history = useMemo(() => pm25HistoryForTime(now), [now])
  const chartValues = useMemo(() => {
    if (debug.enabled && debug.manualValue !== null) {
      const delta = debug.manualValue - liveValue
      return history.map((historicalValue) => Math.max(0, historicalValue + delta))
    }
    return history
  }, [history, debug.enabled, debug.manualValue, liveValue])

  const built = useMemo(
    () => buildPm25Geometry(numericValue),
    [numericValue],
  )
  useEffect(
    () => () => {
      built.points.dispose()
      built.wire.dispose()
    },
    [built],
  )

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uPixelHeight: { value: 300 },
          uColor: { value: new THREE.Color('#ffffff') },
          uDangerPulse: { value: 0 },
        },
        vertexShader: POINT_VERTEX_SHADER,
        fragmentShader: POINT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])

  useEffect(() => {
    material.uniforms.uColor.value.set(isDanger ? DANGER_COLOR : '#ffffff')
  }, [material, isDanger])

  return (
    <div
      className={`pm25-field${debug.enabled ? ' pm25-field--debug' : ''}${
        alertState === 'caution' ? ' is-caution' : ''
      }${isDanger ? ' is-danger' : ''}`}
      role="img"
      aria-label={`Icosphere point cloud of PM2.5 concentration across sensor directions, ${displayValue} micrograms per cubic meter, ${
        isDanger
          ? 'danger level'
          : alertState === 'caution'
            ? 'caution level'
            : 'normal level'
      }. Caution starts at ${PM25_WARNING} and the limit is ${PM25_LIMIT} micrograms per cubic meter. Dots and wireframe strength grow with concentration, over a 24-hour line graph.`}
    >
      <Pm25FlowParticles value={numericValue} danger={isDanger} />
      <Pm25HistoryChart values={chartValues} />
      <SceneShell
        label="Rotating icosphere point cloud whose dots and wireframe visibility grow with PM2.5 concentration, over a 24-hour concentration line graph."
        camera={{ position: [0.75, 1.7, 10.5], fov: 30, target: [0, 0, 0] }}
        autoRotateSpeed={0}
      >
        <group rotation={[0.14, 0, 0.12]}>
          <group ref={icoRef}>
            <mesh>
              <sphereGeometry args={[built.occluderRadius, 48, 32]} />
              <meshBasicMaterial color="#000000" toneMapped={false} />
            </mesh>
            <lineSegments
              ref={wireRef}
              geometry={built.wire}
              frustumCulled={false}
              renderOrder={1}
            >
              <lineBasicMaterial
                color={isDanger ? DANGER_COLOR : '#ffffff'}
                transparent
                opacity={built.wireOpacity}
                depthWrite={false}
                toneMapped={false}
              />
            </lineSegments>
            <IcoPoints geometry={built.points} material={material} />
          </group>
        </group>
        <Pm25IcoRotator groupRef={icoRef} />
        <Pm25DangerAnimator
          danger={isDanger}
          material={material}
          wireRef={wireRef}
          wireOpacity={built.wireOpacity}
        />
      </SceneShell>

      <div className="pm25-readout" aria-hidden="true">
        <span className="pm25-readout__value">{displayValue}</span>
        <span className="pm25-readout__unit">µg/m³</span>
        {alertState !== 'normal' ? (
          <span className="pm25-readout__status">
            {alertState === 'caution' ? 'CAUTION' : '!DANGER!'}
          </span>
        ) : null}
      </div>

      {debug.enabled ? (
        <label className="pm25-debug">
          <span className="pm25-debug__label">DEBUG · µg/m³</span>
          <input
            className="pm25-debug__slider"
            type="range"
            min={PM25_MIN}
            max={40}
            step={0.1}
            value={debug.manualValue ?? Number(liveValue.toFixed(1))}
            onChange={(event) => setPm25ManualValue(Number(event.target.value))}
            aria-label="Debug PM2.5 micrograms per cubic meter override"
          />
          <output className="pm25-debug__value">{displayValue}</output>
        </label>
      ) : null}
    </div>
  )
}
