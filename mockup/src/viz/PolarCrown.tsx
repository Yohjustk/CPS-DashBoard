import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { clamp01, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const SEGMENTS = 96
const BASE_Y = 0.1
const RADIAL_MAX = 2.8
const RAY_SAMPLES = 16
const BANDS = [
  { radius: 0.92, opacity: 0.58 },
  { radius: 1.78, opacity: 0.8 },
  { radius: 2.64, opacity: 0.95 },
]

function radialScale(radius: number): number {
  const t = clamp01((radius - BANDS[0].radius) / (BANDS[BANDS.length - 1].radius - BANDS[0].radius))
  return 1 - 0.1 * t
}

function crownHeight(model: TemperatureModel, u: number, radius: number): number {
  const t = model.normalized(u, clamp01(radius / RADIAL_MAX))
  return BASE_Y + (0.12 + 1.9 * Math.pow(t, 1.05)) * radialScale(radius)
}

type ProbeAnimatorProps = {
  lineRef: RefObject<THREE.LineSegments | null>
  dotRef: RefObject<THREE.Mesh | null>
  model: TemperatureModel
  reducedMotion: boolean
}

function ProbeAnimator({ lineRef, dotRef, model, reducedMotion }: ProbeAnimatorProps) {
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const theta = reducedMotion ? 0.92 : ((time * 0.42) % (Math.PI * 2))
    const u = ((theta / (Math.PI * 2)) % 1 + 1) % 1
    const line = lineRef.current
    if (line) {
      const attribute = line.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let k = 0; k < RAY_SAMPLES - 1; k += 1) {
        const radiusA = 0.18 + (2.74 - 0.18) * (k / (RAY_SAMPLES - 1))
        const radiusB = 0.18 + (2.74 - 0.18) * ((k + 1) / (RAY_SAMPLES - 1))
        const base = k * 2
        attribute.setXYZ(
          base,
          Math.cos(theta) * radiusA,
          crownHeight(model, u, radiusA) + 0.03,
          Math.sin(theta) * radiusA,
        )
        attribute.setXYZ(
          base + 1,
          Math.cos(theta) * radiusB,
          crownHeight(model, u, radiusB) + 0.03,
          Math.sin(theta) * radiusB,
        )
      }
      attribute.needsUpdate = true
    }
    const dot = dotRef.current
    if (dot) {
      dot.position.set(
        Math.cos(theta) * 2.74,
        crownHeight(model, u, 2.74) + 0.07,
        Math.sin(theta) * 2.74,
      )
    }
  })
  return null
}

export function PolarCrown({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const rayLineRef = useRef<THREE.LineSegments>(null)
  const rayDotRef = useRef<THREE.Mesh>(null)

  const bands = useMemo(() => {
    return BANDS.map((band) => {
      const topPositions = new Float32Array(SEGMENTS * 3)
      const curtainPositions = new Float32Array(SEGMENTS * 2 * 3)
      const ribPositions: number[] = []
      const indices: number[] = []
      for (let s = 0; s < SEGMENTS; s += 1) {
        const theta = (s / SEGMENTS) * Math.PI * 2
        const u = s / SEGMENTS
        const x = Math.cos(theta) * band.radius
        const z = Math.sin(theta) * band.radius
        const y = crownHeight(model, u, band.radius)
        topPositions.set([x, y + 0.006, z], s * 3)
        curtainPositions.set([x, y, z], s * 6)
        curtainPositions.set([x, BASE_Y - 0.06, z], s * 6 + 3)
        if (s % 6 === 0) {
          ribPositions.push(
            x * 1.004,
            y - 0.02,
            z * 1.004,
            x * 1.004,
            BASE_Y - 0.05,
            z * 1.004,
          )
        }
      }
      for (let s = 0; s < SEGMENTS; s += 1) {
        const next = (s + 1) % SEGMENTS
        const a = s * 2
        const b = a + 1
        const c = next * 2
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
      const curtain = new THREE.BufferGeometry()
      curtain.setAttribute('position', new THREE.BufferAttribute(curtainPositions, 3))
      curtain.setIndex(indices)
      const top = new THREE.BufferGeometry()
      top.setAttribute('position', new THREE.BufferAttribute(topPositions, 3))
      const ribs = segmentsToGeometry(ribPositions)
      return { ...band, curtain, top, ribs }
    })
  }, [model])

  useEffect(
    () => () => {
      bands.forEach((band) => {
        band.curtain.dispose()
        band.top.dispose()
        band.ribs.dispose()
      })
    },
    [bands],
  )

  const baseGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const y = 0.025
    const rings = [0.92, 1.78, 2.64, 2.95]
    rings.forEach((radius) => {
      for (let s = 0; s < SEGMENTS; s += 1) {
        const a = (s / SEGMENTS) * Math.PI * 2
        const b = ((s + 1) / SEGMENTS) * Math.PI * 2
        out.push(Math.cos(a) * radius, y, Math.sin(a) * radius)
        out.push(Math.cos(b) * radius, y, Math.sin(b) * radius)
      }
    })
    for (let i = 0; i < 24; i += 1) {
      const theta = (i / 24) * Math.PI * 2
      out.push(Math.cos(theta) * 2.95, y, Math.sin(theta) * 2.95)
      out.push(Math.cos(theta) * 3.07, y, Math.sin(theta) * 3.07)
    }
    return segmentsToGeometry(out)
  }, [])

  const rayGeometry = useBufferGeometry(() => {
    return segmentsToGeometry(new Float32Array((RAY_SAMPLES - 1) * 2 * 3))
  }, [])

  return (
    <SceneShell
      label="Concentric thermal ribbons rising like a crown, with height and brightness driven by temperature around the room and a sweeping radial probe."
      camera={{ position: [4.9, 4.4, 6.1], fov: 30, target: [0, 0.85, 0] }}
      autoRotateSpeed={0.3}
      fog={[8.6, 17]}
    >
      <ProbeAnimator
        lineRef={rayLineRef}
        dotRef={rayDotRef}
        model={model}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={baseGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.2} depthWrite={false} toneMapped={false} />
      </lineSegments>

      {bands.map((band, index) => (
        <group key={index}>
          <mesh geometry={band.curtain}>
            <meshBasicMaterial
              color="#000000"
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
            />
          </mesh>
          <lineSegments geometry={band.ribs}>
            <lineBasicMaterial color="#ffffff" transparent opacity={0.15} depthWrite={false} toneMapped={false} />
          </lineSegments>
          <lineLoop geometry={band.top}>
            <lineBasicMaterial
              color="#ffffff"
              transparent
              opacity={band.opacity}
              depthWrite={false}
              toneMapped={false}
            />
          </lineLoop>
        </group>
      ))}

      <lineSegments ref={rayLineRef} geometry={rayGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} toneMapped={false} />
      </lineSegments>
      <mesh ref={rayDotRef}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </SceneShell>
  )
}
