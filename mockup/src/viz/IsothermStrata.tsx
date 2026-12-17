import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { contourSegments, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const COLS = 52
const ROWS = 36
const X_HALF = 3.1
const Z_HALF = 2.1
const BASE_Y = 0.18
const STEP_Y = 0.3
const LEVELS = [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 0.92]
const TOP_Y = BASE_Y + (LEVELS.length - 1) * STEP_Y + 0.3

type LayerAnimatorProps = {
  layersRef: RefObject<Array<THREE.LineSegments | null>>
  reducedMotion: boolean
}

function LayerAnimator({ layersRef, reducedMotion }: LayerAnimatorProps) {
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime
    layersRef.current?.forEach((layer, index) => {
      if (!layer) return
      const baseY = BASE_Y + index * STEP_Y
      layer.position.y = baseY + Math.sin(time * 0.9 + index * 0.55) * 0.028
    })
  })
  return null
}

export function IsothermStrata({ model }: { model: TemperatureModel }) {
  const reducedMotion = useReducedMotion()
  const layersRef = useRef<Array<THREE.LineSegments | null>>([])

  const grid = useMemo(() => model.grid(COLS, ROWS), [model])

  const { layers, peak } = useMemo(() => {
    const built = LEVELS.map((level, index) => {
      const positions: number[] = []
      contourSegments(
        grid,
        COLS,
        ROWS,
        model.minC + level * (model.maxC - model.minC),
        (u, v) => [(u - 0.5) * 2 * X_HALF, 0, (v - 0.5) * 2 * Z_HALF],
        positions,
      )
      return {
        geometry: segmentsToGeometry(positions),
        baseY: BASE_Y + index * STEP_Y,
        opacity: 0.36 + 0.64 * level,
      }
    })

    let best = { u: 0.5, v: 0.5, value: -Infinity }
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const value = grid[r * COLS + c]
        if (value > best.value) {
          best = { u: c / (COLS - 1), v: r / (ROWS - 1), value }
        }
      }
    }
    return {
      layers: built,
      peak: {
        x: (best.u - 0.5) * 2 * X_HALF,
        z: (best.v - 0.5) * 2 * Z_HALF,
      },
    }
  }, [grid, model])

  useEffect(
    () => () => {
      layers.forEach((layer) => layer.geometry.dispose())
    },
    [layers],
  )

  const cageGeometry = useBufferGeometry(() => {
    const out: number[] = []
    const inset = 0.2
    const x0 = -X_HALF - inset
    const x1 = X_HALF + inset
    const z0 = -Z_HALF - inset
    const z1 = Z_HALF + inset
    const y0 = 0.06
    const y1 = TOP_Y

    const corners: Array<[number, number]> = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ]

    corners.forEach(([x, z]) => {
      out.push(x, y0, z, x, y1, z)
    })
    for (let i = 0; i < 4; i += 1) {
      const [ax, az] = corners[i]
      const [bx, bz] = corners[(i + 1) % 4]
      out.push(ax, y0, az, bx, y0, bz)
      out.push(ax, y1, az, bx, y1, bz)
    }
    const tickStart = x0
    LEVELS.forEach((_, index) => {
      const y = BASE_Y + index * STEP_Y
      out.push(tickStart, y, z1, tickStart + 0.13, y, z1)
    })
    return segmentsToGeometry(out)
  }, [])

  const pinGeometry = useBufferGeometry(
    () => segmentsToGeometry([peak.x, 0.06, peak.z, peak.x, TOP_Y, peak.z]),
    [peak],
  )

  return (
    <SceneShell
      label="Stack of illuminated isotherm contour rings floating at successive heights, revealing the temperature landscape in layers."
      camera={{ position: [5.0, 4.6, 6.9], fov: 30, target: [0, 1.2, 0] }}
      autoRotateSpeed={0.25}
      fog={[9, 17]}
    >
      <LayerAnimator layersRef={layersRef} reducedMotion={reducedMotion} />

      <lineSegments geometry={cageGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.1} depthWrite={false} toneMapped={false} />
      </lineSegments>

      <lineSegments geometry={pinGeometry}>
        <lineBasicMaterial color="#ffffff" transparent opacity={0.24} depthWrite={false} toneMapped={false} />
      </lineSegments>

      {layers.map((layer, index) => (
        <lineSegments
          key={index}
          ref={(node) => {
            layersRef.current[index] = node
          }}
          geometry={layer.geometry}
          position={[0, layer.baseY, 0]}
        >
          <lineBasicMaterial
            color="#ffffff"
            transparent
            opacity={layer.opacity}
            depthWrite={false}
            toneMapped={false}
          />
        </lineSegments>
      ))}

      <mesh position={[peak.x, TOP_Y + 0.02, peak.z]}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </SceneShell>
  )
}
