import { useEffect, useMemo, type DependencyList } from 'react'
import * as THREE from 'three'

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function smoothstep01(value: number): number {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}

/** Linear-space grayscale triple used by vertex colours and lit materials. */
export function gray(t: number, low = 0.16, high = 1): [number, number, number] {
  const g = low + (high - low) * clamp01(t)
  return [g, g, g]
}

export function useBufferGeometry(
  factory: () => THREE.BufferGeometry,
  deps: DependencyList,
): THREE.BufferGeometry {
  const geometry = useMemo(factory, deps)
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

export function segmentsToGeometry(
  positions: ArrayLike<number>,
  colors?: ArrayLike<number>,
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(
      positions instanceof Float32Array ? positions : new Float32Array(positions),
      3,
    ),
  )
  if (colors) {
    geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(
        colors instanceof Float32Array ? colors : new Float32Array(colors),
        3,
      ),
    )
  }
  return geometry
}

export type ContourMap = (u: number, v: number) => [number, number, number]

/**
 * Marching squares over a row-major scalar grid. Appends `[x,y,z]` pairs
 * (two points per crossing segment) to `out` and returns it.
 */
export function contourSegments(
  values: Float32Array,
  cols: number,
  rows: number,
  level: number,
  map: ContourMap,
  out: number[] = [],
): number[] {
  const at = (c: number, r: number) => values[r * cols + c]

  const pushPoint = (u: number, v: number) => {
    const point = map(u, v)
    out.push(point[0], point[1], point[2])
  }

  for (let r = 0; r < rows - 1; r += 1) {
    const v0 = r / (rows - 1)
    const v1 = (r + 1) / (rows - 1)
    for (let c = 0; c < cols - 1; c += 1) {
      const u0 = c / (cols - 1)
      const u1 = (c + 1) / (cols - 1)
      const a = at(c, r)
      const b = at(c + 1, r)
      const cc = at(c + 1, r + 1)
      const d = at(c, r + 1)

      const crossings: Array<[number, number]> = []
      const edge = (
        va: number,
        vb: number,
        ua: number,
        va0: number,
        ub: number,
        vb0: number,
      ) => {
        if (va >= level === vb >= level) return
        const t = (level - va) / (vb - va)
        crossings.push([ua + (ub - ua) * t, va0 + (vb0 - va0) * t])
      }

      edge(a, b, u0, v0, u1, v0)
      edge(b, cc, u1, v0, u1, v1)
      edge(cc, d, u1, v1, u0, v1)
      edge(d, a, u0, v1, u0, v0)

      if (crossings.length === 2) {
        pushPoint(crossings[0][0], crossings[0][1])
        pushPoint(crossings[1][0], crossings[1][1])
      } else if (crossings.length === 4) {
        const centerAbove = (a + b + cc + d) / 4 >= level
        const pairs = centerAbove
          ? [[0, 1], [2, 3]]
          : [[0, 3], [1, 2]]
        for (const [first, second] of pairs) {
          pushPoint(crossings[first][0], crossings[first][1])
          pushPoint(crossings[second][0], crossings[second][1])
        }
      }
    }
  }
  return out
}

let dotTexture: THREE.CanvasTexture | null = null

export function getDotTexture(): THREE.CanvasTexture {
  if (dotTexture) return dotTexture
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    )
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.32, 'rgba(255,255,255,0.9)')
    gradient.addColorStop(0.68, 'rgba(255,255,255,0.22)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  dotTexture = texture
  return texture
}
