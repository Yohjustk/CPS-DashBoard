import { jstParts } from './time'

const DAY_MS = 86400000

export const CO2_WARNING_PPM = 800
export const CO2_LIMIT_PPM = 1200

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

export function co2ForTime(now: Date): number {
  const parts = jstParts(now)
  const dateMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(dateMs / DAY_MS)
  const hour = parts.hours + parts.minutes / 60 + parts.seconds / 3600
  const weekday = (new Date(dateMs).getUTCDay() + 6) % 7
  const workday = weekday < 5

  const midday = Math.exp(-Math.pow(hour - 13.5, 2) / (2 * 3.2 * 3.2))
  const late = Math.exp(-Math.pow(hour - 17.5, 2) / (2 * 2.4 * 2.4))
  const occupancy = workday ? 250 * midday + 90 * late : 15 * midday
  const drift =
    (smoothNoise(dayIndex / 3.3, 17) - 0.5) * 180 +
    Math.sin(dayIndex * 0.37 + 0.9) * 40
  const hourNoise = (smoothNoise(dayIndex * 24 + hour, 31) - 0.5) * 30

  const value = 440 + occupancy + drift + hourNoise
  return Math.round(Math.min(CO2_LIMIT_PPM - 90, Math.max(410, value)))
}
