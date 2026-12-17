import { DASHBOARD_DAYS_BACK } from './dateWindow'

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

function hash1(x: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(seed | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

function noise1D(x: number, seed: number): number {
  const x0 = Math.floor(x)
  const t = x - x0
  const smooth = t * t * (3 - 2 * t)
  const a = hash1(x0, seed)
  const b = hash1(x0 + 1, seed)
  return a + (b - a) * smooth
}

type Bump = {
  center: number
  width: number
  amplitude: number
}

export type TemperatureSeries = {
  daysBack: number
  samplesPerDay: number
  valuesByDay: Float32Array[]
}

export const TEMPERATURE_DAYS_BACK = DASHBOARD_DAYS_BACK
export const TEMPERATURE_SAMPLES_PER_DAY = 289

let cachedTemperatureSeries: TemperatureSeries | null = null

export function getTemperatureSeries(): TemperatureSeries {
  if (!cachedTemperatureSeries) {
    cachedTemperatureSeries = createTemperatureSeries({
      daysBack: TEMPERATURE_DAYS_BACK,
      samplesPerDay: TEMPERATURE_SAMPLES_PER_DAY,
    })
  }
  return cachedTemperatureSeries
}

export function sampleSeriesAtFraction(
  values: Float32Array,
  fraction: number,
): number {
  const clamped = Math.min(1, Math.max(0, fraction))
  const segments = values.length - 1
  const position = clamped * segments
  const whole = Math.min(segments, Math.floor(position))
  const local = position - whole
  if (whole >= segments) return values[segments]
  return values[whole] + (values[whole + 1] - values[whole]) * local
}

export function averageSeriesUpToFraction(
  values: Float32Array,
  fraction: number,
): number {
  const clamped = Math.min(1, Math.max(0, fraction))
  const segments = values.length - 1
  if (clamped >= 1) {
    let sum = 0
    for (let i = 0; i < values.length; i += 1) sum += values[i]
    return sum / values.length
  }
  const position = clamped * segments
  const whole = Math.min(segments, Math.floor(position))
  const local = position - whole
  if (whole === 0 && local === 0) return values[0]
  let sum = 0
  for (let i = 0; i < whole; i += 1) sum += values[i]
  const v0 = values[whole]
  const v1 = whole < segments ? values[whole + 1] : v0
  return (sum + v0 * local + 0.5 * (v1 - v0) * local * local) / (whole + local)
}

export function createTemperatureSeries(options: {
  daysBack: number
  samplesPerDay: number
  seed?: number
}): TemperatureSeries {
  const { daysBack, samplesPerDay, seed = 20261217 } = options
  const valuesByDay: Float32Array[] = []

  for (let dayOffset = 0; dayOffset <= daysBack; dayOffset += 1) {
    const random = mulberry32(seed + dayOffset * 7919)
    const dayMean =
      23.2 +
      1.0 * Math.sin(dayOffset * 0.33 + 0.6) +
      0.5 * Math.sin(dayOffset * 0.14 + 1.9)
    const diurnalAmplitude = 1.15 + random() * 0.6
    const peakHour = 13.8 + (random() - 0.5) * 1.8
    const phaseA = random() * Math.PI * 2
    const phaseB = random() * Math.PI * 2
    const periodA = 6.5 + random() * 3.5
    const periodB = 3.6 + random() * 2.4
    const bumpCount = 2 + Math.floor(random() * 2)
    const bumps: Bump[] = Array.from({ length: bumpCount }, () => ({
      center: random() * 24,
      width: 1.0 + random() * 2.2,
      amplitude: (random() * 2 - 0.6) * 1.4,
    }))

    const values = new Float32Array(samplesPerDay)
    for (let i = 0; i < samplesPerDay; i += 1) {
      const hour = (i / (samplesPerDay - 1)) * 24
      let value =
        dayMean +
        diurnalAmplitude * Math.cos(((hour - peakHour) * Math.PI * 2) / 24)
      value += 0.32 * Math.sin(((hour / periodA) * Math.PI * 2) + phaseA)
      value += 0.14 * Math.sin(((hour / periodB) * Math.PI * 2) + phaseB)
      value += 0.5 * (noise1D(hour * 0.32 + dayOffset * 7.31, seed + 101) - 0.5)
      value += 0.14 * (noise1D(hour * 1.1 + dayOffset * 3.17, seed + 211) - 0.5)

      for (const bump of bumps) {
        let distance = Math.abs(hour - bump.center)
        distance = Math.min(distance, 24 - distance)
        value +=
          bump.amplitude *
          Math.exp(-(distance * distance) / (2 * bump.width * bump.width))
      }
      values[i] = value
    }
    valuesByDay.push(values)
  }

  return { daysBack, samplesPerDay, valuesByDay }
}
