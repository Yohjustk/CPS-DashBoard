import { jstParts } from './time'

const DAY_MS = 86400000

export const OCCUPANCY_CAPACITY = 15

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

export function occupancyForTime(now: Date): number {
  const parts = jstParts(now)
  const dateMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(dateMs / DAY_MS)
  const weekday = (new Date(dateMs).getUTCDay() + 6) % 7
  const workday = weekday < 5
  const hour = parts.hours + parts.minutes / 60 + parts.seconds / 3600

  const arrival = 1 / (1 + Math.exp(-(hour - 8.5) * 2.4))
  const departure = 1 / (1 + Math.exp((hour - 18.6) * 1.6))
  const dayPresence = arrival * departure
  const lunch =
    1 - 0.42 * Math.exp(-Math.pow(hour - 12.5, 2) / (2 * 1.0 * 1.0))
  const afternoon =
    1 + 0.12 * Math.exp(-Math.pow(hour - 15.0, 2) / (2 * 2.0 * 2.0))
  const drift = (smoothNoise(dayIndex / 2.4, 53) - 0.5) * 0.14
  const factor = Math.min(1.08, Math.max(0.88, 0.96 + drift))

  const base = workday
    ? OCCUPANCY_CAPACITY * dayPresence * lunch * afternoon * factor
    : 2.6 * Math.exp(-Math.pow(hour - 13.5, 2) / (2 * 3.8 * 3.8))
  const jitter = (smoothNoise(dayIndex * 24 + hour, 71) - 0.5) * 1.3

  return Math.min(
    OCCUPANCY_CAPACITY,
    Math.max(0, Math.round(base + jitter)),
  )
}
