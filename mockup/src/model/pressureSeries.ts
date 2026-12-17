import { jstParts } from './time'
import { DASHBOARD_DAY_COUNT } from './dateWindow'

const HOUR_MS = 3600000
const DAY_MS = 86400000
const JST_OFFSET_MS = 9 * 60 * 60 * 1000

export const PRESSURE_DAY_COUNT = DASHBOARD_DAY_COUNT
export const PRESSURE_SLOT_HOURS = 1
export const PRESSURE_SLOTS_PER_DAY = 24
export const PRESSURE_AXIS_MIN = 1000
export const PRESSURE_AXIS_MAX = 1020

export type PressureCell = {
  key: string
  dayOffset: number
  slotIndex: number
  hour: number
  value: number | null
  isLatest: boolean
}

export function pressureForTime(timeMs: number): number {
  const hours = timeMs / HOUR_MS
  const tide = Math.sin((hours * Math.PI * 2) / 12 + 0.6) * 0.8
  const synoptic =
    Math.sin(hours / 9.5 + 1.1) * 4.3 + Math.sin(hours / 4.1 + 0.3) * 2.1
  const ripple = Math.sin(hours / 2.9 + 2.2) * 0.5
  const value = 1010.3 + tide + synoptic + ripple
  return Math.min(
    PRESSURE_AXIS_MAX - 1.2,
    Math.max(PRESSURE_AXIS_MIN + 2.5, value),
  )
}

export function buildPressureGrid(now: Date): PressureCell[] {
  const parts = jstParts(now)
  const todayMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const hourNow = parts.hours + parts.minutes / 60 + parts.seconds / 3600
  const currentSlot = Math.min(
    PRESSURE_SLOTS_PER_DAY - 1,
    Math.floor(hourNow / PRESSURE_SLOT_HOURS),
  )
  const cells: PressureCell[] = []

  for (let dayOffset = 0; dayOffset < PRESSURE_DAY_COUNT; dayOffset += 1) {
    const dateMs = todayMs - dayOffset * DAY_MS
    for (let slotIndex = 0; slotIndex < PRESSURE_SLOTS_PER_DAY; slotIndex += 1) {
      const hour = slotIndex * PRESSURE_SLOT_HOURS
      const isToday = dayOffset === 0
      const isFuture = isToday && slotIndex > currentSlot
      const isLatest = isToday && slotIndex === currentSlot
      let value: number | null = null
      if (!isFuture) {
        const sampleMs = isLatest
          ? now.getTime()
          : dateMs -
            JST_OFFSET_MS +
            (hour + PRESSURE_SLOT_HOURS / 2) * HOUR_MS
        value = pressureForTime(sampleMs)
      }
      cells.push({
        key: `${dayOffset}-${slotIndex}`,
        dayOffset,
        slotIndex,
        hour,
        value,
        isLatest,
      })
    }
  }
  return cells
}
