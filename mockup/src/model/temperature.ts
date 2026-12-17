export type TemperatureModel = {
  periodic: boolean
  minC: number
  maxC: number
  meanC: number
  nowC: number
  deltaC: number
  sample(u: number, v: number): number
  normalized(u: number, v: number): number
  grid(cols: number, rows: number, options?: { includeEdges?: boolean }): Float32Array
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

function noise2(x: number, y: number, seed: number, periodX = 0): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const wrap = (value: number, period: number) =>
    period > 0 ? ((value % period) + period) % period : value
  const xa = wrap(x0, periodX)
  const xb = wrap(x0 + 1, periodX)
  const a = hash2(xa, y0, seed)
  const b = hash2(xb, y0, seed)
  const c = hash2(xa, y0 + 1, seed)
  const d = hash2(xb, y0 + 1, seed)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

type Hotspot = {
  u: number
  v: number
  sigma: number
  amplitude: number
}

export function createTemperatureModel(
  seed: number,
  options: { periodic?: boolean } = {},
): TemperatureModel {
  const periodic = options.periodic ?? false
  const random = mulberry32(seed)
  const baseC = 23.3 + (random() - 0.5) * 0.9
  const phaseA = random() * Math.PI * 2
  const phaseB = random() * Math.PI * 2
  const diagonal = 0.35 + random() * 0.3

  const hotspots: Hotspot[] = []
  const warmCount = 3 + (random() > 0.45 ? 1 : 0)
  for (let i = 0; i < warmCount; i += 1) {
    hotspots.push({
      u: 0.12 + random() * 0.76,
      v: 0.14 + random() * 0.72,
      sigma: 0.11 + random() * 0.14,
      amplitude: 2.6 + random() * 2.4,
    })
  }
  hotspots.push({
    u: 0.15 + random() * 0.7,
    v: 0.2 + random() * 0.6,
    sigma: 0.16 + random() * 0.12,
    amplitude: -(1.0 + random() * 0.9),
  })

  const f1 = periodic ? 4 : 3.2
  const f2 = periodic ? 8 : 7.2
  const f3 = periodic ? 16 : 14
  const p1 = periodic ? 4 : 0
  const p2 = periodic ? 8 : 0
  const p3 = periodic ? 16 : 0

  function sample(u: number, v: number): number {
    const uu = periodic ? ((u % 1) + 1) % 1 : u
    let temp = baseC
    temp += 0.42 * Math.sin(2 * Math.PI * (periodic ? 2 : 1) * uu + phaseA)
    temp += 0.34 * Math.cos(2 * Math.PI * 1.05 * v + phaseB)
    temp += (noise2(uu * f1, v * f1, seed + 11, p1) - 0.5) * 2.3
    temp += (noise2(uu * f2, v * f2, seed + 29, p2) - 0.5) * 0.8
    temp += (noise2(uu * f3, v * f3, seed + 43, p3) - 0.5) * 0.24
    temp += diagonal * (v - 0.5) * 0.8

    for (const spot of hotspots) {
      let du = uu - spot.u
      if (periodic) {
        du = (((du + 0.5) % 1) + 1) % 1 - 0.5
      }
      const dv = v - spot.v
      const d2 = du * du + dv * dv
      temp += spot.amplitude * Math.exp(-d2 / (2 * spot.sigma * spot.sigma))
    }
    return temp
  }

  let minC = Infinity
  let maxC = -Infinity
  let sum = 0
  const cols = 49
  const rows = 33
  for (let r = 0; r < rows; r += 1) {
    const v = r / (rows - 1)
    for (let c = 0; c < cols; c += 1) {
      const u = c / (cols - 1)
      const value = sample(u, v)
      if (value < minC) minC = value
      if (value > maxC) maxC = value
      sum += value
    }
  }

  return {
    periodic,
    minC,
    maxC,
    meanC: sum / (cols * rows),
    nowC: sample(0.58, 0.43),
    deltaC: Math.round((random() - 0.35) * 1.3 * 10) / 10,
    sample,
    normalized(u: number, v: number) {
      return clamp01((sample(u, v) - minC) / (maxC - minC))
    },
    grid(colsIn: number, rowsIn: number, gridOptions: { includeEdges?: boolean } = {}) {
      const includeEdges = gridOptions.includeEdges ?? true
      const values = new Float32Array(colsIn * rowsIn)
      for (let r = 0; r < rowsIn; r += 1) {
        const v = includeEdges ? r / (rowsIn - 1) : r / rowsIn
        for (let c = 0; c < colsIn; c += 1) {
          const u = includeEdges ? c / (colsIn - 1) : c / colsIn
          values[r * colsIn + c] = sample(u, v)
        }
      }
      return values
    },
  }
}

const modelCache = new Map<string, TemperatureModel>()

export function getTemperatureModel(seed: number, periodic = false): TemperatureModel {
  const key = `${seed}:${periodic ? 'p' : 'r'}`
  const cached = modelCache.get(key)
  if (cached) return cached
  const model = createTemperatureModel(seed, { periodic })
  modelCache.set(key, model)
  return model
}

export function formatC(value: number): string {
  return `${value.toFixed(1)}°C`
}

export function formatRange(model: TemperatureModel): string {
  return `${model.minC.toFixed(1)}–${model.maxC.toFixed(1)}°C`
}

export function formatDelta(value: number): string {
  const sign = value >= 0 ? '+' : '−'
  return `${sign}${Math.abs(value).toFixed(1)}`
}
