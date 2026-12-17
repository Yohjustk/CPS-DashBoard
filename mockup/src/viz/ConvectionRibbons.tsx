import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { clamp01, getDotTexture, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const RIBBONS = 10
const TUBULAR_SEGMENTS = 76
const CONTROL_POINTS = 11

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

type Ribbon = {
  curve: THREE.CatmullRomCurve3
  geometry: THREE.TubeGeometry
  color: THREE.Color
  phase: number
  speed: number
}

type PulseAnimatorProps = {
  pulseGeometry: THREE.BufferGeometry
  ribbons: Ribbon[]
  tmp: THREE.Vector3
  reducedMotion: boolean
}

function PulseAnimator({ pulseGeometry, ribbons, tmp, reducedMotion }: PulseAnimatorProps) {
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const attribute = pulseGeometry.getAttribute('position') as THREE.BufferAttribute
    ribbons.forEach((ribbon, index) => {
      const t = (time * ribbon.speed + ribbon.phase) % 1
      ribbon.curve.getPointAt(t, tmp)
      attribute.setXYZ(index, tmp.x, tmp.y, tmp.z)
    })
    attribute.needsUpdate = true
  })
  return null
}

function buildRibbons(model: TemperatureModel): Ribbon[] {
  const random = createRandom(53117)
  const list: Ribbon[] = []

  for (let i = 0; i < RIBBONS; i += 1) {
    const angle0 = (i / RIBBONS) * Math.PI * 2 + (random() - 0.5) * 0.5
    const turns = 0.62 + 0.28 * (i % 3) + random() * 0.12
    const maxRadius = 1.5 + (i % 4) * 0.3 + random() * 0.18
    const topHeight = 2.0 + (i % 4) * 0.27 + random() * 0.22
    const points: THREE.Vector3[] = []

    for (let k = 0; k < CONTROL_POINTS; k += 1) {
      const t = k / (CONTROL_POINTS - 1)
      const theta = angle0 + turns * Math.PI * 2 * t
      const radius =
        0.42 +
        (maxRadius - 0.42) * Math.pow(t, 0.82) +
        0.24 * Math.sin(Math.PI * 2 * 0.85 * t + i * 1.1) * Math.sin(Math.PI * t)
      const y = Math.max(
        0.13,
        0.16 +
          topHeight * Math.pow(t, 1.04) +
          0.22 * Math.sin(Math.PI * 2 * t + i * 1.3) * (1 - 0.35 * t),
      )
      points.push(new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius))
    }

    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5)

    let heatSum = 0
    for (let k = 1; k < CONTROL_POINTS; k += 1) {
      const point = points[k]
      const u = clamp01(point.x / 5.6 + 0.5)
      const v = clamp01(point.z / 4.4 + 0.5)
      heatSum += model.normalized(u, v)
    }
    const heat = heatSum / (CONTROL_POINTS - 1)
    const radius = 0.024 + 0.034 * heat + 0.008 * (i % 2)
    const geometry = new THREE.TubeGeometry(curve, TUBULAR_SEGMENTS, radius, 6, false)
    const color = new THREE.Color().setScalar(0.42 + 0.58 * Math.pow(heat, 0.8))

    list.push({
      curve,
      geometry,
      color,
      phase: random(),
      speed: 0.12 + 0.07 * random(),
    })
  }

  return list
}

export function ConvectionRibbons({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const ribbons = useMemo(() => buildRibbons(model), [model])

  useEffect(
    () => () => {
      ribbons.forEach((ribbon) => ribbon.geometry.dispose())
    },
    [ribbons],
  )

  const pulseGeometry = useBufferGeometry(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(RIBBONS * 3), 3),
    )
    return geometry
  }, [])

  const tmp = useMemo(() => new THREE.Vector3(), [])

  const floorGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const y = 0.02
    const rings = [1.1, 2.0, 2.9]
    const segments = 72
    rings.forEach((radius) => {
      for (let s = 0; s < segments; s += 1) {
        const a = (s / segments) * Math.PI * 2
        const b = ((s + 1) / segments) * Math.PI * 2
        out.push(Math.cos(a) * radius, y, Math.sin(a) * radius)
        out.push(Math.cos(b) * radius, y, Math.sin(b) * radius)
      }
    })
    for (let i = 0; i < 16; i += 1) {
      const theta = (i / 16) * Math.PI * 2
      out.push(Math.cos(theta) * 2.9, y, Math.sin(theta) * 2.9)
      out.push(Math.cos(theta) * 3.03, y, Math.sin(theta) * 3.03)
    }
    out.push(0, 0.02, 0, 0, 2.65, 0)
    return segmentsToGeometry(out)
  }, [])

  return (
    <SceneShell
      label="Sculptural stream tubes tracing convection paths, with travelling pulses marking airflow and brightness following temperature."
      camera={{ position: [5.4, 4.3, 7.1], fov: 32, target: [0, 1.25, 0] }}
      autoRotateSpeed={0.4}
      lit
      fog={[9.5, 19]}
    >
      <PulseAnimator
        pulseGeometry={pulseGeometry}
        ribbons={ribbons}
        tmp={tmp}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={floorGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.13} depthWrite={false} toneMapped={false} />
      </lineSegments>

      {ribbons.map((ribbon, index) => (
        <mesh key={index} geometry={ribbon.geometry}>
          <meshStandardMaterial
            color={ribbon.color}
            roughness={0.46}
            metalness={0.12}
            transparent
            opacity={0.94}
          />
        </mesh>
      ))}

      <points geometry={pulseGeometry}>
        <pointsMaterial
          map={getDotTexture()}
          size={0.11}
          color="#ffffff"
          sizeAttenuation
          transparent
          opacity={1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          alphaTest={0.02}
          toneMapped={false}
          fog={false}
        />
      </points>
    </SceneShell>
  )
}
