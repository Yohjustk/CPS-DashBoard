import { jstParts } from './time'

const DAY_MS = 86400000

export const TRASH_SEGMENT_COUNT = 8

export type TrashBinReading = {
  key: 'burnable' | 'nonBurnable'
  fillPercent: number
}

export type TrashStatus = {
  burnable: TrashBinReading
  nonBurnable: TrashBinReading
}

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

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function trashStatusForTime(now: Date): TrashStatus {
  const parts = jstParts(now)
  const dateMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(dateMs / DAY_MS)
  const hour = parts.hours + parts.minutes / 60 + parts.seconds / 3600

  const burnableElapsed = ((hour - 20) % 24 + 24) % 24
  const burnableFactor = 0.76 + 0.22 * smoothNoise(dayIndex / 1.9, 113)
  const burnableFill = clampPercent(
    (burnableElapsed / 24) * 100 * burnableFactor,
  )

  const nonBurnableElapsed =
    ((dayIndex * 24 + hour - 15) % 72 + 72) % 72
  const nonBurnableFactor =
    0.72 + 0.24 * smoothNoise(dayIndex / 2.9, 157)
  const nonBurnableFill = clampPercent(
    (nonBurnableElapsed / 72) * 100 * nonBurnableFactor,
  )

  return {
    burnable: {
      key: 'burnable',
      fillPercent: burnableFill,
    },
    nonBurnable: {
      key: 'nonBurnable',
      fillPercent: nonBurnableFill,
    },
  }
}
