import { jstParts } from './time'

const HOUR_MS = 3600000
const DAY_MS = 86400000
const JST_OFFSET_MS = 9 * 60 * 60 * 1000

export const LUX_THRESHOLD = 300
export const LUX_DISPLAY_MAX = 800
export const LIGHTING_HISTORY_SAMPLES = 120

export type LightingState = {
  lux: number
  isOn: boolean
}

export type LightingHistorySample = {
  clockHour: number
  lux: number
  isOn: boolean
}

export type LightingOnInterval = {
  startHour: number
  endHour: number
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

function pulse(hour: number, start: number, end: number, edge: number): number {
  const rise = 1 / (1 + Math.exp(-(hour - start) / edge))
  const fall = 1 / (1 + Math.exp((hour - end) / edge))
  return rise * fall
}

export function luxForTimestamp(timeMs: number): number {
  const parts = jstParts(new Date(timeMs))
  const dateMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(dateMs / DAY_MS)
  const weekday = (new Date(dateMs).getUTCDay() + 6) % 7
  const workday = weekday < 5
  const hour = parts.hours + parts.minutes / 60 + parts.seconds / 3600

  const ambient =
    22 + 14 * (0.5 + 0.5 * Math.sin((hour / 24) * Math.PI * 2 - 1.3))
  const morning = pulse(hour, 6.2, 11.4, 0.28)
  const afternoon = pulse(hour, 12.5, 21.6, 0.28)
  const session = Math.max(morning, afternoon)
  const dayScale = workday ? 1 : 0.6
  const brightness =
    0.82 +
    0.18 * smoothNoise(dayIndex * 24 + hour, 43) +
    0.05 * Math.sin(hour * 1.7 + dayIndex * 0.9)

  return Math.max(0, Math.round(ambient + session * dayScale * 650 * brightness))
}

export function lightingStateForTime(now: Date): LightingState {
  const lux = luxForTimestamp(now.getTime())
  return { lux, isOn: lux >= LUX_THRESHOLD }
}

function timestampForClockHour(
  clockHour: number,
  nowHour: number,
  todayMs: number,
): number {
  const useYesterday = clockHour > nowHour
  return (
    todayMs -
    JST_OFFSET_MS +
    (useYesterday ? -DAY_MS : 0) +
    clockHour * HOUR_MS
  )
}

export function buildLightingHistory(
  now: Date,
  sampleCount = LIGHTING_HISTORY_SAMPLES,
): { samples: LightingHistorySample[]; onIntervals: LightingOnInterval[] } {
  const parts = jstParts(now)
  const todayMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const nowHour = parts.hours + parts.minutes / 60 + parts.seconds / 3600
  const stepHours = 24 / sampleCount
  const samples: LightingHistorySample[] = []

  for (let index = 0; index < sampleCount; index += 1) {
    const clockHour = (index + 0.5) * stepHours
    const timestamp = timestampForClockHour(clockHour, nowHour, todayMs)
    const lux = luxForTimestamp(timestamp)
    samples.push({ clockHour, lux, isOn: lux >= LUX_THRESHOLD })
  }

  const onIntervals: LightingOnInterval[] = []
  let intervalStart: number | null = null
  samples.forEach((sample, index) => {
    if (sample.isOn) {
      if (intervalStart === null) intervalStart = index * stepHours
    } else if (intervalStart !== null) {
      onIntervals.push({
        startHour: intervalStart,
        endHour: index * stepHours,
      })
      intervalStart = null
    }
  })
  if (intervalStart !== null) {
    onIntervals.push({ startHour: intervalStart, endHour: 24 })
  }
  if (
    onIntervals.length > 1 &&
    onIntervals[0].startHour === 0 &&
    onIntervals[onIntervals.length - 1].endHour === 24
  ) {
    const first = onIntervals.shift()
    const last = onIntervals.pop()
    if (first && last) {
      onIntervals.push({
        startHour: last.startHour,
        endHour: first.endHour + 24,
      })
    }
  }

  return { samples, onIntervals }
}
