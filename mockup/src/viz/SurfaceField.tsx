import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { contourSegments, gray, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const COLS = 38
const ROWS = 24
const X_HALF = 3.05
const Z_HALF = 2.0
const BASE_Y = 0.12
const HEIGHT = 2.05
const CONTOUR_LEVELS = [0.32, 0.5, 0.67, 0.82, 0.94]

function heightAt(model: TemperatureModel, u: number, v: number): number {
  return BASE_Y + HEIGHT * Math.pow(model.normalized(u, v), 1.15)
}

function liftVertex(
  positions: Float32Array,
  index: number,
  lift: number,
  out: number[],
): void {
  out.push(positions[index], positions[index + 1] + lift, positions[index + 2])
}

type ScanAnimatorProps = {
  lineRef: RefObject<THREE.LineSegments | null>
  model: TemperatureModel
  reducedMotion: boolean
}

function ScanAnimator({ lineRef, model, reducedMotion }: ScanAnimatorProps) {
  useFrame(({ clock }) => {
    const line = lineRef.current
    if (!line) return
    const cycle = reducedMotion ? 0.62 : ((clock.elapsedTime * 0.085) % 1)
    const u = 0.5 - 0.5 * Math.cos(cycle * Math.PI * 2)
    const scanX = (u - 0.5) * 2 * X_HALF
    const attribute = line.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let r = 0; r < ROWS - 1; r += 1) {
      const v0 = r / (ROWS - 1)
      const v1 = (r + 1) / (ROWS - 1)
      const base = r * 2
      attribute.setXYZ(
        base,
        scanX,
        heightAt(model, u, v0) + 0.035,
        (v0 - 0.5) * 2 * Z_HALF,
      )
      attribute.setXYZ(
        base + 1,
        scanX,
        heightAt(model, u, v1) + 0.035,
        (v1 - 0.5) * 2 * Z_HALF,
      )
    }
    attribute.needsUpdate = true
  })
  return null
}

export function SurfaceField({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const scanLineRef = useRef<THREE.LineSegments>(null)

  const data = useMemo(() => {
    const values = model.grid(COLS, ROWS)
    const positions = new Float32Array(COLS * ROWS * 3)
    let peak = { x: 0, y: 0, z: 0, value: -Infinity }
    for (let r = 0; r < ROWS; r += 1) {
      const v = r / (ROWS - 1)
      for (let c = 0; c < COLS; c += 1) {
        const u = c / (COLS - 1)
        const x = (u - 0.5) * 2 * X_HALF
        const z = (v - 0.5) * 2 * Z_HALF
        const y = heightAt(model, u, v)
        const index = (r * COLS + c) * 3
        positions[index] = x
        positions[index + 1] = y
        positions[index + 2] = z
        const value = values[r * COLS + c]
        if (value > peak.value) peak = { x, y, z, value }
      }
    }
    return { values, positions, peak }
  }, [model])

  const fillGeometry = useBufferGeometry(() => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(data.positions.slice(), 3),
    )
    const indices: number[] = []
    for (let r = 0; r < ROWS - 1; r += 1) {
      for (let c = 0; c < COLS - 1; c += 1) {
        const a = r * COLS + c
        const b = a + 1
        const d = a + COLS
        const e = d + 1
        indices.push(a, d, b, b, d, e)
      }
    }
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }, [data])

  const wireGeometry = useBufferGeometry(() => {
    const out: number[] = []
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS - 1; c += 1) {
        liftVertex(data.positions, (r * COLS + c) * 3, 0.012, out)
        liftVertex(data.positions, (r * COLS + c + 1) * 3, 0.012, out)
      }
    }
    for (let c = 0; c < COLS; c += 1) {
      for (let r = 0; r < ROWS - 1; r += 1) {
        liftVertex(data.positions, (r * COLS + c) * 3, 0.012, out)
        liftVertex(data.positions, ((r + 1) * COLS + c) * 3, 0.012, out)
      }
    }
    return segmentsToGeometry(out)
  }, [data])

  const contourGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const colors: number[] = []
    for (const level of CONTOUR_LEVELS) {
      const before = positions.length
      const threshold = model.minC + level * (model.maxC - model.minC)
      contourSegments(data.values, COLS, ROWS, threshold, (u, v) => [
        (u - 0.5) * 2 * X_HALF,
        heightAt(model, u, v) + 0.022,
        (v - 0.5) * 2 * Z_HALF,
      ], positions)
      const [shade] = gray(0.46 + 0.54 * level)
      for (let i = before; i < positions.length; i += 3) {
        colors.push(shade, shade, shade)
      }
    }
    return segmentsToGeometry(positions, colors)
  }, [data, model])

  const rimGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const add = (c: number, r: number) => {
      liftVertex(data.positions, (r * COLS + c) * 3, 0.03, out)
    }
    for (let r = 0; r < ROWS - 1; r += 1) {
      add(0, r)
      add(0, r + 1)
      add(COLS - 1, r)
      add(COLS - 1, r + 1)
    }
    for (let c = 0; c < COLS - 1; c += 1) {
      add(c, 0)
      add(c + 1, 0)
      add(c, ROWS - 1)
      add(c + 1, ROWS - 1)
    }
    return segmentsToGeometry(out)
  }, [data])

  const floorGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const y = 0.012
    const margin = 0.18
    for (let i = 0; i <= 8; i += 1) {
      const x = (i / 8 - 0.5) * 2 * (X_HALF + margin)
      out.push(x, y, -Z_HALF - margin, x, y, Z_HALF + margin)
    }
    for (let j = 0; j <= 5; j += 1) {
      const z = (j / 5 - 0.5) * 2 * (Z_HALF + margin)
      out.push(-X_HALF - margin, y, z, X_HALF + margin, y, z)
    }
    return segmentsToGeometry(out)
  }, [])

  const dropGeometry = useBufferGeometry(
    () => segmentsToGeometry([0, 0.02, 0, 0, data.peak.y, 0]),
    [data],
  )

  const scanGeometry = useBufferGeometry(() => {
    const positions = new Float32Array((ROWS - 1) * 2 * 3)
    return segmentsToGeometry(positions)
  }, [])

  return (
    <SceneShell
      label="3D surface field of temperature across the lab floor, drawn as a wireframe terrain with contour rings and a moving scan line."
      camera={{ position: [5.7, 4.5, 6.6], fov: 30, target: [0, 0.82, 0] }}
      autoRotateSpeed={0.26}
      fog={[8.8, 17]}
    >
      <ScanAnimator
        lineRef={scanLineRef}
        model={model}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={floorGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <mesh geometry={fillGeometry}>
        <meshBasicMaterial
          color="#000000"
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>

      <lineSegments geometry={wireGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.16} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <lineSegments geometry={contourGeometry}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={1}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>

      <lineSegments geometry={rimGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.64} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <lineSegments ref={scanLineRef} geometry={scanGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <group position={[data.peak.x, 0, data.peak.z]}>
        <lineSegments geometry={dropGeometry}>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
        </lineSegments>
        <mesh position={[0, data.peak.y + 0.07, 0]}>
          <sphereGeometry args={[0.055, 16, 16]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>
    </SceneShell>
  )
}
