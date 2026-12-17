import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { gray, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const COLS = 9
const ROWS = 7
const COUNT = COLS * ROWS
const SPACING = 0.62
const BASE_HEIGHT = 0.28
const HEIGHT_RANGE = 2.6

type Bar = {
  x: number
  z: number
  height: number
  shade: number
  phase: number
}

type ColumnAnimatorProps = {
  meshRef: RefObject<THREE.InstancedMesh | null>
  bars: Bar[]
  dummy: THREE.Object3D
  reducedMotion: boolean
}

function ColumnAnimator({ meshRef, bars, dummy, reducedMotion }: ColumnAnimatorProps) {
  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const time = reducedMotion ? 0 : clock.elapsedTime
    for (let i = 0; i < bars.length; i += 1) {
      const bar = bars[i]
      const pulse = 1 + 0.035 * Math.sin(time * 0.85 + bar.phase)
      dummy.position.set(bar.x, (bar.height * pulse) / 2, bar.z)
      dummy.scale.set(1, bar.height * pulse, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return null
}

export function ColumnField({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const meshRef = useRef<THREE.InstancedMesh>(null)

  const bars = useMemo(() => {
    const items = []
    for (let r = 0; r < ROWS; r += 1) {
      const v = r / (ROWS - 1)
      for (let c = 0; c < COLS; c += 1) {
        const u = c / (COLS - 1)
        const t = model.normalized(u, v)
        items.push({
          x: (c - (COLS - 1) / 2) * SPACING,
          z: (r - (ROWS - 1) / 2) * SPACING,
          height: BASE_HEIGHT + HEIGHT_RANGE * Math.pow(t, 1.25),
          shade: gray(t, 0.2, 1)[0],
          phase: u * 5.3 + v * 7.1,
        })
      }
    }
    return items
  }, [model])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const color = new THREE.Color()
    bars.forEach((bar, index) => {
      color.setScalar(bar.shade)
      mesh.setColorAt(index, color)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [bars])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  const floorGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const y = 0.02
    const halfX = ((COLS - 1) / 2) * SPACING + 0.38
    const halfZ = ((ROWS - 1) / 2) * SPACING + 0.38
    for (let i = 0; i <= COLS; i += 1) {
      const x = -halfX + (i / COLS) * halfX * 2
      out.push(x, y, -halfZ, x, y, halfZ)
    }
    for (let j = 0; j <= ROWS; j += 1) {
      const z = -halfZ + (j / ROWS) * halfZ * 2
      out.push(-halfX, y, z, halfX, y, z)
    }
    return segmentsToGeometry(out)
  }, [])

  return (
    <SceneShell
      label="Grid of vertical columns whose height and brightness encode temperature across the sensor array."
      camera={{ position: [5.9, 4.9, 7.1], fov: 30, target: [0, 1.05, 0] }}
      autoRotateSpeed={0.3}
      lit
      fog={[8, 16.5]}
    >
      <ColumnAnimator
        meshRef={meshRef}
        bars={bars}
        dummy={dummy}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={floorGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.12} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
        <boxGeometry args={[0.42, 1, 0.42]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} metalness={0.08} />
      </instancedMesh>
    </SceneShell>
  )
}
