import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import {
  clamp01,
  getDotTexture,
  gray,
  segmentsToGeometry,
  useBufferGeometry,
} from './geometry'
import { SceneShell } from './SceneShell'

const TOTAL_POINTS = 1250
const X_LIMIT = 2.85
const Z_LIMIT = 2.0
const Y_BASE = 0.14
const Y_RANGE = 2.6
const DROP_LINES = 18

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

type DriftLayer = {
  positions: Float32Array
  colors: Float32Array
  size: number
  opacity: number
  drift: number
}

type BuiltPointCloud = {
  layers: DriftLayer[]
  drops: number[]
}

function buildPointCloud(model: TemperatureModel): BuiltPointCloud {
  const random = createRandom(108171)
  const gauss = () => random() + random() + random() - 1.5

  const centers: Array<{ x: number; z: number; weight: number }> = []
  for (let r = 0; r < 9; r += 1) {
    for (let c = 0; c < 12; c += 1) {
      const u = (c + 0.5) / 12
      const v = (r + 0.5) / 9
      const t = model.normalized(u, v)
      if (t > 0.72) {
        centers.push({
          x: (u - 0.5) * 2 * X_LIMIT,
          z: (v - 0.5) * 2 * Z_LIMIT,
          weight: t,
        })
      }
    }
  }
  if (centers.length === 0) centers.push({ x: 0, z: 0, weight: 0.8 })

  const points: Array<{ x: number; y: number; z: number; t: number }> = []
  for (let i = 0; i < TOTAL_POINTS; i += 1) {
    const clustered = random() < 0.62
    let x: number
    let z: number
    if (clustered) {
      const center = centers[Math.floor(random() * centers.length)]
      x = center.x + gauss() * 0.52
      z = center.z + gauss() * 0.36
    } else {
      x = (random() * 2 - 1) * X_LIMIT
      z = (random() * 2 - 1) * Z_LIMIT
    }
    x = Math.max(-X_LIMIT, Math.min(X_LIMIT, x))
    z = Math.max(-Z_LIMIT, Math.min(Z_LIMIT, z))
    const u = clamp01(x / (2 * X_LIMIT) + 0.5)
    const v = clamp01(z / (2 * Z_LIMIT) + 0.5)
    const surface = model.normalized(u, v)
    const elevation = Math.pow(random(), 1.2)
    const scale = clustered ? 0.38 + 0.62 * surface : 0.72
    const y = Y_BASE + Y_RANGE * elevation * scale
    const t = clamp01(0.68 * surface + 0.32 * (y / (Y_BASE + Y_RANGE)))
    points.push({ x, y, z, t })
  }

  const lowPositions: number[] = []
  const lowColors: number[] = []
  const hotPositions: number[] = []
  const hotColors: number[] = []
  const corePositions: number[] = []
  const coreColors: number[] = []

  for (const point of points) {
    const lowShade = gray(0.16 + 0.34 * point.t)[0]
    lowPositions.push(point.x, point.y, point.z)
    lowColors.push(lowShade, lowShade, lowShade)

    if (point.t >= 0.62) {
      const hotShade = gray(0.55 + 0.35 * ((point.t - 0.62) / 0.38))[0]
      hotPositions.push(point.x, point.y, point.z)
      hotColors.push(hotShade, hotShade, hotShade)
    }
    if (point.t >= 0.82) {
      corePositions.push(point.x, point.y, point.z)
      coreColors.push(1, 1, 1)
    }
  }

  const hottest = [...points]
    .sort((a, b) => b.t - a.t)
    .slice(0, DROP_LINES)
  const drops: number[] = []
  for (const point of hottest) {
    drops.push(point.x, 0.03, point.z, point.x, point.y, point.z)
  }

  const layers: DriftLayer[] = [
    {
      positions: new Float32Array(lowPositions),
      colors: new Float32Array(lowColors),
      size: 0.072,
      opacity: 0.8,
      drift: 0.055,
    },
    {
      positions: new Float32Array(hotPositions),
      colors: new Float32Array(hotColors),
      size: 0.115,
      opacity: 0.95,
      drift: 0.04,
    },
    {
      positions: new Float32Array(corePositions),
      colors: new Float32Array(coreColors),
      size: 0.2,
      opacity: 1,
      drift: 0.03,
    },
  ]

  return { layers, drops }
}

function DriftingPoints({ layer }: { layer: DriftLayer }) {
  const reducedMotion = useReducedMotion()
  const geometry = useBufferGeometry(() => {
    const built = new THREE.BufferGeometry()
    built.setAttribute('position', new THREE.BufferAttribute(layer.positions.slice(), 3))
    built.setAttribute('color', new THREE.BufferAttribute(layer.colors.slice(), 3))
    return built
  }, [layer])

  const phases = useMemo(() => {
    const count = layer.positions.length / 3
    const values = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      values[i] = (i * 0.618) % (Math.PI * 2)
    }
    return values
  }, [layer])

  useFrame(({ clock }) => {
    if (reducedMotion) return
    const time = clock.elapsedTime
    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute
    const base = layer.positions
    for (let i = 0; i < attribute.count; i += 1) {
      const index = i * 3
      const phase = phases[i]
      attribute.setXYZ(
        i,
        base[index] + Math.sin(time * 0.31 + phase) * layer.drift,
        base[index + 1] + Math.sin(time * 0.47 + phase * 1.7) * layer.drift * 0.85,
        base[index + 2] + Math.cos(time * 0.27 + phase * 0.8) * layer.drift,
      )
    }
    attribute.needsUpdate = true
  })

  return (
    <points geometry={geometry}>
      <pointsMaterial
        map={getDotTexture()}
        vertexColors
        size={layer.size}
        sizeAttenuation
        transparent
        opacity={layer.opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        alphaTest={0.02}
        toneMapped={false}
        fog={false}
      />
    </points>
  )
}

export function ThermalPointCloud({ model }: { model: TemperatureModel }) {
  const cloud = useMemo(() => buildPointCloud(model), [model])

  const dropGeometry = useBufferGeometry(() => segmentsToGeometry(cloud.drops), [cloud])

  const ringGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const y = 0.02
    const ringRadii = [1.35, 2.1, 2.85]
    const segments = 84
    ringRadii.forEach((radius) => {
      for (let s = 0; s < segments; s += 1) {
        const a = (s / segments) * Math.PI * 2
        const b = ((s + 1) / segments) * Math.PI * 2
        out.push(
          Math.cos(a) * radius,
          y,
          Math.sin(a) * radius * (Z_LIMIT / X_LIMIT),
          Math.cos(b) * radius,
          y,
          Math.sin(b) * radius * (Z_LIMIT / X_LIMIT),
        )
      }
    })
    for (let i = 0; i < 12; i += 1) {
      const theta = (i / 12) * Math.PI * 2
      out.push(
        Math.cos(theta) * 2.85,
        y,
        Math.sin(theta) * 2.85 * (Z_LIMIT / X_LIMIT),
        Math.cos(theta) * 3.02,
        y,
        Math.sin(theta) * 3.02 * (Z_LIMIT / X_LIMIT),
      )
    }
    return segmentsToGeometry(out)
  }, [])

  return (
    <SceneShell
      label="Glowing particle cloud where point brightness and elevation encode temperature, with drop lines anchoring hot samples to the floor."
      camera={{ position: [4.9, 4.0, 6.7], fov: 34, target: [0, 1.15, 0] }}
      autoRotateSpeed={0.34}
      fog={[10, 20]}
    >
      <lineSegments geometry={ringGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.16} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <lineSegments geometry={dropGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.18} depthWrite={false} toneMapped={false} />
      </lineSegments>

      {cloud.layers.map((layer, index) => (
        <DriftingPoints key={index} layer={layer} />
      ))}
    </SceneShell>
  )
}
