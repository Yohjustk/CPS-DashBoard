import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { clamp01, gray, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const NX = 6
const NY = 5
const NZ = 6
const COUNT = NX * NY * NZ
const SPACING = 0.52
const HALF_X = ((NX - 1) / 2) * SPACING
const HALF_Y = ((NY - 1) / 2) * SPACING
const HALF_Z = ((NZ - 1) / 2) * SPACING

type Voxel = {
  x: number
  y: number
  z: number
  size: number
  shade: number
  phase: number
}

type VoxelAnimatorProps = {
  meshRef: RefObject<THREE.InstancedMesh | null>
  scanLineRef: RefObject<THREE.LineLoop | null>
  scanPlaneRef: RefObject<THREE.Mesh | null>
  voxels: Voxel[]
  dummy: THREE.Object3D
  reducedMotion: boolean
}

function VoxelAnimator({
  meshRef,
  scanLineRef,
  scanPlaneRef,
  voxels,
  dummy,
  reducedMotion,
}: VoxelAnimatorProps) {
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    const mesh = meshRef.current
    if (mesh) {
      for (let i = 0; i < voxels.length; i += 1) {
        const voxel = voxels[i]
        const bob = 1 + 0.045 * Math.sin(time * 0.75 + voxel.phase)
        dummy.position.set(
          voxel.x,
          voxel.y + Math.sin(time * 0.6 + voxel.phase) * 0.025,
          voxel.z,
        )
        dummy.scale.setScalar(voxel.size * bob)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }

    const scanH = HALF_Y + 0.36
    const cycle = reducedMotion ? 0.58 : (Math.sin(time * 0.32) + 1) / 2
    const scanY = -scanH + cycle * scanH * 2
    if (scanLineRef.current) scanLineRef.current.position.y = scanY
    if (scanPlaneRef.current) scanPlaneRef.current.position.y = scanY
  })
  return null
}

export function VoxelVolume({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const scanLineRef = useRef<THREE.LineLoop>(null)
  const scanPlaneRef = useRef<THREE.Mesh>(null)

  const voxels = useMemo(() => {
    const items = []
    for (let iy = 0; iy < NY; iy += 1) {
      const vertical = iy / (NY - 1)
      for (let iz = 0; iz < NZ; iz += 1) {
        const v = iz / (NZ - 1)
        for (let ix = 0; ix < NX; ix += 1) {
          const u = ix / (NX - 1)
          const surface = model.normalized(u, v)
          const t = clamp01(0.68 * surface + 0.32 * vertical)
          items.push({
            x: (ix - (NX - 1) / 2) * SPACING,
            y: (iy - (NY - 1) / 2) * SPACING,
            z: (iz - (NZ - 1) / 2) * SPACING,
            size: 0.07 + 0.3 * Math.pow(t, 1.25),
            shade: gray(0.1 + 0.9 * t)[0],
            phase: u * 5.1 + v * 4.3 + vertical * 6.2,
          })
        }
      }
    }
    return items
  }, [model])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const color = new THREE.Color()
    voxels.forEach((voxel, index) => {
      color.setScalar(voxel.shade)
      mesh.setColorAt(index, color)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [voxels])

  const dummy = useMemo(() => new THREE.Object3D(), [])

  const cageGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const x0 = -HALF_X - maxSize()
    const x1 = HALF_X + maxSize()
    const z0 = -HALF_Z - maxSize()
    const z1 = HALF_Z + maxSize()
    const y0 = -HALF_Y - maxSize()
    const y1 = HALF_Y + maxSize()
    const corners: Array<[number, number]> = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ]
    corners.forEach(([x, z]) => out.push(x, y0, z, x, y1, z))
    for (let i = 0; i < 4; i += 1) {
      const [ax, az] = corners[i]
      const [bx, bz] = corners[(i + 1) % 4]
      out.push(ax, y0, az, bx, y0, bz)
      out.push(ax, y1, az, bx, y1, bz)
    }
    for (let i = 0; i <= 6; i += 1) {
      const x = x0 + ((x1 - x0) * i) / 6
      out.push(x, y0, z0, x, y0, z1)
      const z = z0 + ((z1 - z0) * i) / 6
      out.push(x0, y0, z, x1, y0, z)
    }
    return segmentsToGeometry(out)
  }, [])

  const scanOutlineGeometry = useBufferGeometry(() => {
    const pad = maxSize() + 0.01
    const x0 = -HALF_X - pad
    const x1 = HALF_X + pad
    const z0 = -HALF_Z - pad
    const z1 = HALF_Z + pad
    const loop = new Float32Array([
      x0, 0, z0,
      x1, 0, z0,
      x1, 0, z1,
      x0, 0, z1,
    ])
    return segmentsToGeometry(loop)
  }, [])

  return (
    <SceneShell
      label="Volumetric lattice of cubes scaled and brightened by local temperature, crossed by a sweeping horizontal scan plane."
      camera={{ position: [5.2, 4.2, 6.2], fov: 30, target: [0, 0.05, 0] }}
      autoRotateSpeed={0.33}
      lit
      fog={[8.4, 16.5]}
    >
      <VoxelAnimator
        meshRef={meshRef}
        scanLineRef={scanLineRef}
        scanPlaneRef={scanPlaneRef}
        voxels={voxels}
        dummy={dummy}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={cageGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.14} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.72} metalness={0.06} />
      </instancedMesh>

      <lineLoop ref={scanLineRef} geometry={scanOutlineGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} toneMapped={false} />
      </lineLoop>

      <mesh ref={scanPlaneRef} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2 * (HALF_X + maxSize()), 2 * (HALF_Z + maxSize())]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.035}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </SceneShell>
  )
}

function maxSize(): number {
  return 0.24
}
