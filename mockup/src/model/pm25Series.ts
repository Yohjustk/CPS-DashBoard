import { jstParts } from './time'

const DAY_MS = 86400000

export const PM25_WARNING = 15
export const PM25_LIMIT = 35
export const PM25_MIN = 2
export const PM25_HISTORY_HOURS = 24
export const PM25_HISTORY_STEP_MINUTES = 15

function hash(value: number, salt: number): number {
  let h = Math.imul(value, 374761393) + Math.imul(salt, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

function smoothNoise(x: number, salt: number): number {
  const whole = Math.floor(x)
  const fraction = x - whole
  const smooth = fraction * fraction * (3 - 2 * fraction)
  const a = hash(whole, salt)
  const b = hash(whole + 1, salt)
  return a + (b - a) * smooth
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function lobe(dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, width: number): number {
  return Math.exp((dx * cx + dy * cy + dz * cz - 1) / width)
}

export function pm25ForTime(now: Date): number {
  const parts = jstParts(now)
  const dateMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(dateMs / DAY_MS)
  const hour = parts.hours + parts.minutes / 60 + parts.seconds / 3600
  const weekday = (new Date(dateMs).getUTCDay() + 6) % 7
  const workday = weekday < 5

  const morning = Math.exp(-Math.pow(hour - 8.2, 2) / (2 * 1.7 * 1.7))
  const evening = Math.exp(-Math.pow(hour - 18.6, 2) / (2 * 2.1 * 2.1))
  const midday = Math.exp(-Math.pow(hour - 13.2, 2) / (2 * 3.4 * 3.4))
  const traffic = workday
    ? morning * 8.5 + evening * 10 + midday * 3.2
    : evening * 1.5 + midday * 2.4
  const drift =
    (smoothNoise(dayIndex / 2.6, 19) - 0.5) * 7 +
    Math.sin(dayIndex * 0.31 + 1.3) * 1.8
  const hourNoise = (smoothNoise(dayIndex * 24 + hour, 37) - 0.5) * 2.4

  return Math.min(
    PM25_LIMIT - 1,
    Math.max(PM25_MIN + 2, 11.6 + traffic + drift + hourNoise),
  )
}

export function pm25HistoryForTime(now: Date): number[] {
  const stepMs = PM25_HISTORY_STEP_MINUTES * 60 * 1000
  const steps = (PM25_HISTORY_HOURS * 60) / PM25_HISTORY_STEP_MINUTES
  const values: number[] = []
  for (let index = 0; index < steps; index += 1) {
    values.push(pm25ForTime(new Date(now.getTime() - (steps - index) * stepMs)))
  }
  values.push(pm25ForTime(now))
  return values
}

export function pm25VertexValue(
  direction: readonly [number, number, number],
  base: number,
): number {
  const [dx, dy, dz] = direction
  const plume = lobe(dx, dy, dz, 0.58, 0.24, 0.78, 0.38)
  const pocket = lobe(dx, dy, dz, -0.64, -0.3, 0.71, 0.28)
  const wake = lobe(dx, dy, dz, 0.15, -0.86, -0.49, 0.34)
  const field = clamp01(0.02 + 0.95 * plume + 0.62 * pocket + 0.38 * wake)
  return Math.min(PM25_LIMIT, Math.max(PM25_MIN, base * (0.45 + 1.08 * field)))
}
