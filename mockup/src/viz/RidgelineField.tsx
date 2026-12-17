import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { getDotTexture, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const RIDGES = 11
const SAMPLES = 84
const X_HALF = 3.05
const Z_HALF = 2.15
const BASE_Y = 0.08
const HEIGHT = 1.78

function ridgeHeight(model: TemperatureModel, u: number, v: number): number {
  return BASE_Y + HEIGHT * Math.pow(model.normalized(u, v), 1.05)
}

type CursorAnimatorProps = {
  pointsRef: RefObject<THREE.Points | null>
  model: TemperatureModel
  reducedMotion: boolean
}

function CursorAnimator({ pointsRef, model, reducedMotion }: CursorAnimatorProps) {
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const cycle = reducedMotion ? 0.68 : ((time * 0.07) % 1)
    const u = 0.5 - 0.5 * Math.cos(cycle * Math.PI * 2)
    const cursorX = (u - 0.5) * 2 * X_HALF
    const points = pointsRef.current
    if (!points) return
    const attribute = points.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < RIDGES; i += 1) {
      const v = i / (RIDGES - 1)
      attribute.setXYZ(
        i,
        cursorX,
        ridgeHeight(model, u, v) + 0.035,
        (v - 0.5) * 2 * Z_HALF,
      )
    }
    attribute.needsUpdate = true
  })
  return null
}

export function RidgelineField({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const cursorLineRef = useRef<THREE.Points>(null)

  const ridges = useMemo(() => {
    const list: Array<{
      curtain: THREE.BufferGeometry
      top: THREE.BufferGeometry
      opacity: number
    }> = []
    for (let i = 0; i < RIDGES; i += 1) {
      const v = i / (RIDGES - 1)
      const z = (v - 0.5) * 2 * Z_HALF
      const profile: Array<{ x: number; y: number }> = []
      const curtainPositions = new Float32Array(SAMPLES * 2 * 3)
      const indices: number[] = []
      for (let s = 0; s < SAMPLES; s += 1) {
        const u = s / (SAMPLES - 1)
        const x = (u - 0.5) * 2 * X_HALF
        const y = ridgeHeight(model, u, v)
        profile.push({ x, y })
        curtainPositions.set([x, y, z], s * 6)
        curtainPositions.set([x, BASE_Y - 0.03, z], s * 6 + 3)
        if (s < SAMPLES - 1) {
          const a = s * 2
          const b = a + 1
          const c = a + 2
          const d = a + 3
          indices.push(a, c, b, b, c, d)
        }
      }
      const topPositions = new Float32Array((SAMPLES - 1) * 2 * 3)
      for (let s = 0; s < SAMPLES - 1; s += 1) {
        const a = profile[s]
        const b = profile[s + 1]
        topPositions.set([a.x, a.y + 0.012, z, b.x, b.y + 0.012, z], s * 6)
      }
      const curtain = new THREE.BufferGeometry()
      curtain.setAttribute('position', new THREE.BufferAttribute(curtainPositions, 3))
      curtain.setIndex(indices)
      const top = new THREE.BufferGeometry()
      top.setAttribute('position', new THREE.BufferAttribute(topPositions, 3))
      list.push({ curtain, top, opacity: 0.38 + 0.58 * (i / (RIDGES - 1)) })
    }
    return list
  }, [model])

  useEffect(
    () => () => {
      ridges.forEach((ridge) => {
        ridge.curtain.dispose()
        ridge.top.dispose()
      })
    },
    [ridges],
  )

  const referenceGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const backZ = -Z_HALF - 0.14
    const x0 = -X_HALF - 0.16
    const x1 = X_HALF + 0.16
    for (const y of [BASE_Y + 0.4, BASE_Y + 1.0, BASE_Y + 1.6]) {
      out.push(x0, y, backZ, x1, y, backZ)
    }
    out.push(x0, BASE_Y - 0.02, backZ, x0, BASE_Y + 1.85, backZ)
    out.push(x1, BASE_Y - 0.02, backZ, x1, BASE_Y + 1.85, backZ)
    out.push(x0, BASE_Y - 0.02, Z_HALF + 0.16, x1, BASE_Y - 0.02, Z_HALF + 0.16)
    out.push(x0, BASE_Y - 0.02, backZ, x0, BASE_Y - 0.02, Z_HALF + 0.16)
    out.push(x1, BASE_Y - 0.02, backZ, x1, BASE_Y - 0.02, Z_HALF + 0.16)
    return segmentsToGeometry(out)
  }, [])

  const cursorGeometry = useBufferGeometry(() => {
    const positions = new Float32Array(RIDGES * 3)
    for (let i = 0; i < RIDGES; i += 1) {
      positions[i * 3] = 0
      positions[i * 3 + 1] = BASE_Y
      positions[i * 3 + 2] = (i / (RIDGES - 1) - 0.5) * 2 * Z_HALF
    }
    return segmentsToGeometry(positions)
  }, [])

  return (
    <SceneShell
      label="Waterfall of stacked temperature profiles drawn as white ridgelines over black curtains, with a moving sampling cursor."
      camera={{ position: [5.7, 4.1, 7.6], fov: 30, target: [0, 0.9, 0] }}
      autoRotateSpeed={0.24}
      fog={[9.4, 18]}
    >
      <CursorAnimator
        pointsRef={cursorLineRef}
        model={model}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={referenceGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.14} depthWrite={false} toneMapped={false} />
      </lineSegments>

      {ridges.map((ridge, index) => (
        <group key={index}>
          <mesh geometry={ridge.curtain}>
            <meshBasicMaterial
              color="#000000"
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={1}
              polygonOffsetUnits={1}
            />
          </mesh>
          <lineSegments geometry={ridge.top}>
            <lineBasicMaterial
              color="#ffffff"
              transparent
              opacity={ridge.opacity}
              depthWrite={false}
              toneMapped={false}
            />
          </lineSegments>
        </group>
      ))}

      <points ref={cursorLineRef} geometry={cursorGeometry}>
        <pointsMaterial
          map={getDotTexture()}
          size={0.115}
          color="#ffffff"
          transparent
          opacity={1}
          depthWrite={false}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
    </SceneShell>
  )
}
