import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useNow } from '../hooks/useNow'
import { useReducedMotion } from '../hooks/useReducedMotion'
import {
  meetingStartForTime,
  meetingStatusForTime,
} from '../model/meetingSeries'
import { SceneShell } from './SceneShell'

const NODE_COUNT = 40
const NEIGHBOR_COUNT = 4
const LONG_LINK_CHANCE = 0.65
const NODE_SEED = 4159
const TAU = Math.PI * 2

const IDLE_AMPLITUDE = 0.045
const ACTIVE_AMPLITUDE = 0.36
const IDLE_SPEED = 0.15
const ACTIVE_SPEED = 1.35
const IDLE_SPIN = 0.018
const ACTIVE_SPIN = 0.15

const FACE_OPACITY_IDLE = 0.17
const FACE_OPACITY_ACTIVE = 0.21
const FACE_TONE_IDLE = 0.36
const FACE_TONE_ACTIVE = 1
const LINE_OPACITY_IDLE = 0.18
const LINE_OPACITY_ACTIVE = 0.36
const LINE_TONE_IDLE = 0.45
const LINE_TONE_ACTIVE = 1
const NODE_SCALE_IDLE = 0.94
const NODE_SCALE_ACTIVE = 1.06

const CAMERA = {
  position: [0.3, 0.12, 5.6] as [number, number, number],
  fov: 34,
  target: [0, 0, 0] as [number, number, number],
}

const GROUP_ROTATION: [number, number, number] = [0.1, -0.3, -0.08]

const NODE_VERTEX_SHADER = `
  uniform float uPixelHeight;
  uniform float uScale;
  uniform float uEnergy;
  attribute float aSize;
  varying float vEnergy;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float size =
      3.6 * aSize * uScale * uPixelHeight * projectionMatrix[1][1] /
      max(0.001, -mvPosition.z) * 0.5;
    gl_PointSize = clamp(size, 6.0, 64.0);
    vEnergy = uEnergy;
  }
`

const NODE_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  varying float vEnergy;

  void main() {
    vec2 q = gl_PointCoord - vec2(0.5);
    float dist = length(q);
    float outer = 0.34;
    float aa = 0.022;
    float idle = clamp(1.0 - vEnergy, 0.0, 1.0);
    float inside = 1.0 - smoothstep(outer - aa, outer + aa, dist);
    float inner = outer - 0.095 * idle;
    float fill = 1.0 - smoothstep(inner - aa, inner + aa, dist);
    float ring = clamp(inside - fill, 0.0, 1.0);
    float ringMix = clamp(ring / max(inside, 0.0001), 0.0, 1.0);
    vec3 fillColor = mix(uColor, vec3(0.0), idle);
    vec3 color = mix(fillColor, uColor, ringMix);
    float halo = (1.0 - smoothstep(outer, 0.5, dist)) * 0.15 * vEnergy;
    float alpha = clamp(inside + halo * (1.0 - inside), 0.0, 1.0);
    if (alpha <= 0.003) discard;
    gl_FragColor = vec4(color, alpha);
  }
`

type PlexusTopology = {
  basePositions: Float32Array
  nodeSizes: Float32Array
  edges: Uint16Array
  triangles: Uint16Array
  faceColors: Float32Array
  phases: Float32Array
  frequencies: Float32Array
  weights: Float32Array
  directions: Float32Array
}

type PlexusScene = {
  nodes: THREE.BufferGeometry
  edges: THREE.BufferGeometry
  faces: THREE.BufferGeometry
  nodeMaterial: THREE.ShaderMaterial
  lineMaterial: THREE.LineBasicMaterial
  faceMaterial: THREE.MeshBasicMaterial
}

type MeetingPlexusAnimatorProps = {
  active: boolean
  scene: PlexusScene
  topology: PlexusTopology
  groupRef: RefObject<THREE.Group | null>
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function writeUnitVector(
  random: () => number,
  target: Float32Array,
  offset: number,
): void {
  const z = random() * 2 - 1
  const angle = random() * TAU
  const radius = Math.sqrt(1 - z * z)
  target[offset] = radius * Math.cos(angle)
  target[offset + 1] = radius * Math.sin(angle)
  target[offset + 2] = z
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function generateNodes(random: () => number): Float32Array {
  const positions: number[] = []
  let attempts = 0
  while (positions.length < NODE_COUNT * 3 && attempts < 6000) {
    attempts += 1
    const theta = random() * TAU
    const cosPhi = random() * 2 - 1
    const sinPhi = Math.sqrt(1 - cosPhi * cosPhi)
    const radius = Math.cbrt(random())
    const x = radius * sinPhi * Math.cos(theta) * 2.2
    const y = radius * cosPhi * 1.32
    const z = radius * sinPhi * Math.sin(theta) * 1.15
    let tooClose = false
    for (let j = 0; j < positions.length; j += 3) {
      const dx = x - positions[j]
      const dy = y - positions[j + 1]
      const dz = z - positions[j + 2]
      if (dx * dx + dy * dy + dz * dz < 0.3 * 0.3) {
        tooClose = true
        break
      }
    }
    if (!tooClose) positions.push(x, y, z)
  }
  return new Float32Array(positions)
}

function buildTopology(): PlexusTopology {
  const random = createRandom(NODE_SEED)
  const basePositions = generateNodes(random)
  const count = basePositions.length / 3

  const edgeMap = new Map<string, [number, number]>()
  const addEdge = (a: number, b: number) => {
    if (a === b) return
    const key = edgeKey(a, b)
    if (!edgeMap.has(key)) edgeMap.set(key, a < b ? [a, b] : [b, a])
  }

  for (let i = 0; i < count; i += 1) {
    const neighbors: Array<[number, number]> = []
    for (let j = 0; j < count; j += 1) {
      if (i === j) continue
      const dx = basePositions[i * 3] - basePositions[j * 3]
      const dy = basePositions[i * 3 + 1] - basePositions[j * 3 + 1]
      const dz = basePositions[i * 3 + 2] - basePositions[j * 3 + 2]
      neighbors.push([dx * dx + dy * dy + dz * dz, j])
    }
    neighbors.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    for (let k = 0; k < NEIGHBOR_COUNT; k += 1) {
      addEdge(i, neighbors[k][1])
    }
    if (random() < LONG_LINK_CHANCE) {
      const maxRank = Math.min(neighbors.length, 12)
      const rank =
        NEIGHBOR_COUNT + Math.floor(random() * (maxRank - NEIGHBOR_COUNT))
      addEdge(i, neighbors[rank][1])
    }
  }

  const edgeList = [...edgeMap.values()]
  const triangleList: Array<[number, number, number]> = []
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      if (!edgeMap.has(edgeKey(i, j))) continue
      for (let k = j + 1; k < count; k += 1) {
        if (edgeMap.has(edgeKey(i, k)) && edgeMap.has(edgeKey(j, k))) {
          triangleList.push([i, j, k])
        }
      }
    }
  }

  const edges = new Uint16Array(edgeList.length * 2)
  edgeList.forEach(([a, b], index) => {
    edges[index * 2] = a
    edges[index * 2 + 1] = b
  })

  const triangles = new Uint16Array(triangleList.length * 3)
  const faceColors = new Float32Array(triangleList.length * 9)
  triangleList.forEach(([a, b, c], index) => {
    triangles[index * 3] = a
    triangles[index * 3 + 1] = b
    triangles[index * 3 + 2] = c
    const shade = 0.55 + 0.45 * Math.pow(random(), 0.8)
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const offset = index * 9 + vertex * 3
      faceColors[offset] = shade
      faceColors[offset + 1] = shade
      faceColors[offset + 2] = shade
    }
  })

  const nodeSizes = new Float32Array(count)
  for (let i = 0; i < count; i += 1) {
    nodeSizes[i] =
      i % 7 === 0 ? 0.052 + random() * 0.012 : 0.024 + random() * 0.018
  }

  const phases = new Float32Array(count)
  const frequencies = new Float32Array(count)
  const weights = new Float32Array(count)
  const directions = new Float32Array(count * 9)
  for (let i = 0; i < count; i += 1) {
    phases[i] = random() * TAU
    frequencies[i] = 0.62 + random() * 0.75
    weights[i] = 0.8 + random() * 0.45
    writeUnitVector(random, directions, i * 9)
    writeUnitVector(random, directions, i * 9 + 3)
    writeUnitVector(random, directions, i * 9 + 6)
  }

  return {
    basePositions,
    nodeSizes,
    edges,
    triangles,
    faceColors,
    phases,
    frequencies,
    weights,
    directions,
  }
}

function buildEdgePositions(topology: PlexusTopology): Float32Array {
  const { basePositions, edges } = topology
  const positions = new Float32Array(edges.length * 3)
  for (let index = 0; index < edges.length; index += 2) {
    const a = edges[index] * 3
    const b = edges[index + 1] * 3
    const offset = index * 3
    positions[offset] = basePositions[a]
    positions[offset + 1] = basePositions[a + 1]
    positions[offset + 2] = basePositions[a + 2]
    positions[offset + 3] = basePositions[b]
    positions[offset + 4] = basePositions[b + 1]
    positions[offset + 5] = basePositions[b + 2]
  }
  return positions
}

function buildFacePositions(topology: PlexusTopology): Float32Array {
  const { basePositions, triangles } = topology
  const positions = new Float32Array(triangles.length * 3)
  for (let index = 0; index < triangles.length; index += 1) {
    const source = triangles[index] * 3
    const offset = index * 3
    positions[offset] = basePositions[source]
    positions[offset + 1] = basePositions[source + 1]
    positions[offset + 2] = basePositions[source + 2]
  }
  return positions
}

function mix(idle: number, active: number, energy: number): number {
  return THREE.MathUtils.lerp(idle, active, energy)
}

function applyEnergy(scene: PlexusScene, energy: number): void {
  scene.faceMaterial.opacity = mix(
    FACE_OPACITY_IDLE,
    FACE_OPACITY_ACTIVE,
    energy,
  )
  scene.faceMaterial.color.setScalar(
    mix(FACE_TONE_IDLE, FACE_TONE_ACTIVE, energy),
  )
  scene.lineMaterial.opacity = mix(
    LINE_OPACITY_IDLE,
    LINE_OPACITY_ACTIVE,
    energy,
  )
  scene.lineMaterial.color.setScalar(
    mix(LINE_TONE_IDLE, LINE_TONE_ACTIVE, energy),
  )
  scene.nodeMaterial.uniforms.uEnergy.value = energy
  scene.nodeMaterial.uniforms.uScale.value = mix(
    NODE_SCALE_IDLE,
    NODE_SCALE_ACTIVE,
    energy,
  )
}

function createPlexusScene(
  topology: PlexusTopology,
  energy: number,
): PlexusScene {
  const nodes = new THREE.BufferGeometry()
  nodes.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array(topology.basePositions),
      3,
    ).setUsage(THREE.DynamicDrawUsage),
  )
  nodes.setAttribute(
    'aSize',
    new THREE.BufferAttribute(topology.nodeSizes, 1),
  )

  const edges = new THREE.BufferGeometry()
  edges.setAttribute(
    'position',
    new THREE.BufferAttribute(buildEdgePositions(topology), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  )

  const faces = new THREE.BufferGeometry()
  faces.setAttribute(
    'position',
    new THREE.BufferAttribute(buildFacePositions(topology), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  )
  faces.setAttribute(
    'color',
    new THREE.BufferAttribute(topology.faceColors, 3),
  )

  const nodeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uPixelHeight: { value: 300 },
      uColor: { value: new THREE.Color(1, 1, 1) },
      uEnergy: { value: energy },
      uScale: { value: mix(NODE_SCALE_IDLE, NODE_SCALE_ACTIVE, energy) },
    },
    vertexShader: NODE_VERTEX_SHADER,
    fragmentShader: NODE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  })

  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: LINE_OPACITY_ACTIVE,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  })

  const faceMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: FACE_OPACITY_ACTIVE,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  })

  const scene: PlexusScene = {
    nodes,
    edges,
    faces,
    nodeMaterial,
    lineMaterial,
    faceMaterial,
  }
  applyEnergy(scene, energy)
  return scene
}

function MeetingPlexusAnimator({
  active,
  scene,
  topology,
  groupRef,
}: MeetingPlexusAnimatorProps) {
  const reducedMotion = useReducedMotion()
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)
  const state = useRef({
    energy: active ? 1 : 0,
    phase: 0,
    rotation: 0,
  })

  useEffect(() => {
    scene.nodeMaterial.uniforms.uPixelHeight.value = size.height * dpr
  }, [scene, size.height, dpr])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const current = state.current
    const target = active ? 1 : 0
    const energy = reducedMotion
      ? target
      : THREE.MathUtils.damp(current.energy, target, 2.2, dt)
    current.energy = energy

    if (!reducedMotion) {
      current.phase += dt * mix(IDLE_SPEED, ACTIVE_SPEED, energy)
      current.rotation += dt * mix(IDLE_SPIN, ACTIVE_SPIN, energy)
    }

    const group = groupRef.current
    if (group && !reducedMotion) {
      group.rotation.y = GROUP_ROTATION[1] + current.rotation
      group.rotation.x =
        GROUP_ROTATION[0] + 0.04 * energy * Math.sin(current.phase * 0.41)
      group.rotation.z =
        GROUP_ROTATION[2] +
        0.055 * energy * Math.sin(current.phase * 0.57 + 0.9)
    }

    const phase = reducedMotion ? 0 : current.phase
    const amplitude = reducedMotion
      ? 0
      : mix(IDLE_AMPLITUDE, ACTIVE_AMPLITUDE, energy)
    const { basePositions, directions, phases, frequencies, weights } =
      topology
    const { edges, triangles } = topology

    const nodeAttribute = scene.nodes.getAttribute(
      'position',
    ) as THREE.BufferAttribute
    const nodePositions = nodeAttribute.array as Float32Array
    const count = basePositions.length / 3
    for (let i = 0; i < count; i += 1) {
      const base = i * 3
      const direction = i * 9
      const phaseOffset = phases[i]
      const angle = phase * frequencies[i] + phaseOffset
      const first = Math.sin(angle)
      const second = Math.sin(angle * 1.67 + phaseOffset * 2.2)
      const third = Math.sin(angle * 0.53 + phaseOffset * 0.6 + 1.3)
      const scale = amplitude * weights[i]
      nodePositions[base] =
        basePositions[base] +
        scale *
          (directions[direction] * first +
            0.52 * directions[direction + 3] * second +
            0.32 * directions[direction + 6] * third)
      nodePositions[base + 1] =
        basePositions[base + 1] +
        scale *
          (directions[direction + 1] * first +
            0.52 * directions[direction + 4] * second +
            0.32 * directions[direction + 7] * third)
      nodePositions[base + 2] =
        basePositions[base + 2] +
        scale *
          (directions[direction + 2] * first +
            0.52 * directions[direction + 5] * second +
            0.32 * directions[direction + 8] * third)
    }
    nodeAttribute.needsUpdate = true

    const edgeAttribute = scene.edges.getAttribute(
      'position',
    ) as THREE.BufferAttribute
    const edgePositions = edgeAttribute.array as Float32Array
    for (let index = 0; index < edges.length; index += 2) {
      const a = edges[index] * 3
      const b = edges[index + 1] * 3
      const offset = index * 3
      edgePositions[offset] = nodePositions[a]
      edgePositions[offset + 1] = nodePositions[a + 1]
      edgePositions[offset + 2] = nodePositions[a + 2]
      edgePositions[offset + 3] = nodePositions[b]
      edgePositions[offset + 4] = nodePositions[b + 1]
      edgePositions[offset + 5] = nodePositions[b + 2]
    }
    edgeAttribute.needsUpdate = true

    const faceAttribute = scene.faces.getAttribute(
      'position',
    ) as THREE.BufferAttribute
    const facePositions = faceAttribute.array as Float32Array
    for (let index = 0; index < triangles.length; index += 1) {
      const source = triangles[index] * 3
      const offset = index * 3
      facePositions[offset] = nodePositions[source]
      facePositions[offset + 1] = nodePositions[source + 1]
      facePositions[offset + 2] = nodePositions[source + 2]
    }
    faceAttribute.needsUpdate = true

    applyEnergy(scene, energy)
  })

  return null
}

export function MeetingPlexus() {
  const now = useNow(1000)
  const active = meetingStatusForTime(now)
  const startLabel = meetingStartForTime(now)
  const topology = useMemo(() => buildTopology(), [])
  const initialEnergy = useRef(active ? 1 : 0)
  const scene = useMemo(
    () => createPlexusScene(topology, initialEnergy.current),
    [topology],
  )
  const groupRef = useRef<THREE.Group>(null)
  const nodeCount = topology.basePositions.length / 3
  const linkCount = topology.edges.length / 2
  const facetCount = topology.triangles.length / 3

  useEffect(
    () => () => {
      scene.nodes.dispose()
      scene.edges.dispose()
      scene.faces.dispose()
      scene.nodeMaterial.dispose()
      scene.lineMaterial.dispose()
      scene.faceMaterial.dispose()
    },
    [scene],
  )

  return (
    <div
      className={`meeting-field${active ? ' is-active' : ''}`}
      role="img"
      aria-label={
        active
          ? 'CPSLab meeting in session: a 3D plexus network of white-filled circular nodes whose translucent white membranes are bright and shift rapidly.'
          : 'No CPSLab meeting: a 3D plexus network of black circular nodes with white outlines whose membranes are dark and drift slowly.'
      }
    >
      <SceneShell
        label="3D plexus network of circular nodes, connecting lines, and translucent triangular membranes that brighten and move faster while the meeting is in session."
        camera={CAMERA}
        autoRotateSpeed={0}
      >
        <group ref={groupRef} rotation={GROUP_ROTATION}>
          <mesh
            geometry={scene.faces}
            material={scene.faceMaterial}
            frustumCulled={false}
            renderOrder={0}
          />
          <lineSegments
            geometry={scene.edges}
            material={scene.lineMaterial}
            frustumCulled={false}
            renderOrder={1}
          />
          <points
            geometry={scene.nodes}
            material={scene.nodeMaterial}
            frustumCulled={false}
            renderOrder={2}
          />
        </group>
        <MeetingPlexusAnimator
          active={active}
          scene={scene}
          topology={topology}
          groupRef={groupRef}
        />
      </SceneShell>

      <div className="meeting-hud" aria-hidden="true">
        <div className="meeting-hud__block meeting-hud__block--key">
          <span className="meeting-hud__head">PLEXUS</span>
          <div
            className={`meeting-hud__legend${active ? ' is-current' : ''}`}
          >
            <span className="meeting-node-swatch meeting-node-swatch--active" />
            <span>ACTIVE</span>
          </div>
          <div
            className={`meeting-hud__legend${active ? '' : ' is-current'}`}
          >
            <span className="meeting-node-swatch meeting-node-swatch--idle" />
            <span>IDLE</span>
          </div>
          <div className="meeting-hud__legend">
            <span className="meeting-line-swatch" />
            <span>LINK</span>
          </div>
          <div className="meeting-hud__legend">
            <span className="meeting-face-swatch" />
            <span>MEMBRANE</span>
          </div>
        </div>

        <div className="meeting-hud__block meeting-hud__block--summary">
          <span className="meeting-hud__head">SESSION</span>
          <div className="meeting-hud__stat">
            <span className="meeting-hud__label">STATE</span>
            <span className="meeting-hud__value">
              {active ? 'ACTIVE' : 'IDLE'}
            </span>
          </div>
          <div className="meeting-hud__stat">
            <span className="meeting-hud__label">START</span>
            <span className="meeting-hud__value">{startLabel}</span>
          </div>
          <div className="meeting-hud__stat">
            <span className="meeting-hud__label">NODES</span>
            <span className="meeting-hud__value">{nodeCount}</span>
          </div>
          <div className="meeting-hud__stat">
            <span className="meeting-hud__label">LINKS</span>
            <span className="meeting-hud__value">{linkCount}</span>
          </div>
          <div className="meeting-hud__stat">
            <span className="meeting-hud__label">FACETS</span>
            <span className="meeting-hud__value">{facetCount}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
