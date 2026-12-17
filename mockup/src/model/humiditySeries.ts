import { jstParts } from './time'
import {
  DASHBOARD_DATE_LABEL_OFFSETS,
  DASHBOARD_DATE_LABEL_STEP_DAYS,
  DASHBOARD_DAY_COUNT,
} from './dateWindow'

const DAY_MS = 86400000

export const HUMIDITY_DAYS = DASHBOARD_DAY_COUNT
export const HUMIDITY_HOURS = 24
export const HUMIDITY_MIN_PERCENT = 30
export const HUMIDITY_MAX_PERCENT = 80

export const HUMIDITY_MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export const HUMIDITY_HOUR_LABELS = [0, 3, 6, 9, 12, 15, 18, 21] as const

function hash(dayIndex: number, salt: number): number {
  let h = Math.imul(dayIndex, 374761393) + Math.imul(salt, 668265263)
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

function dailyHumidity(dayIndex: number): number {
  const slow =
    Math.sin(dayIndex * 0.115 + 0.8) * 7.5 +
    Math.sin(dayIndex * 0.041 + 2.3) * 5
  const noiseA = (smoothNoise(dayIndex / 2.7, 11) - 0.5) * 21
  const noiseB = (smoothNoise(dayIndex / 1.15, 29) - 0.5) * 9
  const jitter = (hash(dayIndex, 47) - 0.5) * 3
  return 53 + slow + noiseA + noiseB + jitter
}

export function humidityForHour(dayIndex: number, hour: number): number {
  const absoluteHour = dayIndex * 24 + hour
  const diurnal = 5 * Math.cos(((hour - 5) * Math.PI * 2) / 24)
  const intraDay = (smoothNoise(absoluteHour / 2.6, 61) - 0.5) * 5
  const jitter = (hash(absoluteHour, 73) - 0.5) * 2.6
  const value = dailyHumidity(dayIndex) + diurnal + intraDay + jitter
  return Math.round(
    Math.min(HUMIDITY_MAX_PERCENT - 1, Math.max(HUMIDITY_MIN_PERCENT + 2, value)),
  )
}

export function currentHumidity(now: Date): number {
  const parts = jstParts(now)
  const todayMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const dayIndex = Math.floor(todayMs / DAY_MS)
  return humidityForHour(dayIndex, parts.hours)
}

export type HumidityBandDay = {
  key: string
  dayColumn: number
  dayIndex: number
  dateMs: number
  values: Array<number | null>
  lastHour: number
  min: number
  max: number
  average: number
  isToday: boolean
}

export type HumidityDateLabel = {
  label: string
  startIndex: number
  span: number
}

export type HumidityPeak = {
  dayColumn: number
  hourIndex: number
  dateMs: number
  value: number
}

export type HumidityHeatmapData = {
  days: HumidityBandDay[]
  dateLabels: HumidityDateLabel[]
  average: number
  minValue: number
  maxValue: number
  peak: HumidityPeak | null
  currentHour: number
}

export function buildHumidityBands(
  now: Date,
  dayCount = HUMIDITY_DAYS,
): HumidityHeatmapData {
  const parts = jstParts(now)
  const todayMs = Date.UTC(parts.year, parts.month - 1, parts.day)
  const startMs = todayMs - (dayCount - 1) * DAY_MS
  const currentHour = parts.hours

  const days: HumidityBandDay[] = []
  for (let dayColumn = 0; dayColumn < dayCount; dayColumn += 1) {
    const dateMs = startMs + dayColumn * DAY_MS
    const dayIndex = Math.floor(dateMs / DAY_MS)
    const isToday = dayColumn === dayCount - 1
    const lastHour = isToday ? currentHour : HUMIDITY_HOURS - 1
    const values: Array<number | null> = []
    let min = Infinity
    let max = -Infinity
    let sum = 0
    let count = 0
    for (let hour = 0; hour < HUMIDITY_HOURS; hour += 1) {
      if (hour > lastHour) {
        values.push(null)
        continue
      }
      const value = humidityForHour(dayIndex, hour)
      values.push(value)
      sum += value
      count += 1
      if (value < min) min = value
      if (value > max) max = value
    }
    days.push({
      key: `${dayColumn}-${dayIndex}`,
      dayColumn,
      dayIndex,
      dateMs,
      values,
      lastHour,
      min: Number.isFinite(min) ? min : 0,
      max: Number.isFinite(max) ? max : 0,
      average: count > 0 ? sum / count : 0,
      isToday,
    })
  }

  let total = 0
  let count = 0
  let minValue = Infinity
  let maxValue = -Infinity
  let peak: HumidityPeak | null = null
  for (const day of days) {
    for (let hour = 0; hour < day.values.length; hour += 1) {
      const value = day.values[hour]
      if (value === null) continue
      total += value
      count += 1
      if (value < minValue) minValue = value
      if (value > maxValue) maxValue = value
      if (!peak || value > peak.value) {
        peak = {
          dayColumn: day.dayColumn,
          hourIndex: hour,
          dateMs: day.dateMs,
          value,
        }
      }
    }
  }

  const rawDates = DASHBOARD_DATE_LABEL_OFFSETS.map(
    (dayOffset) => dayCount - 1 - dayOffset,
  )
    .filter((dayColumn) => dayColumn >= 0 && dayColumn < dayCount)
    .sort((a, b) => a - b)
  const dateLabels: HumidityDateLabel[] = rawDates.map((startIndex, index) => {
    const date = new Date(startMs + startIndex * DAY_MS)
    const month = String(date.getUTCMonth() + 1).padStart(2, '0')
    const day = String(date.getUTCDate()).padStart(2, '0')
    const nextStart =
      index < rawDates.length - 1
        ? rawDates[index + 1]
        : Math.min(dayCount, startIndex + DASHBOARD_DATE_LABEL_STEP_DAYS)
    return {
      label: `${month}/${day}`,
      startIndex,
      span: Math.max(1, nextStart - startIndex),
    }
  })

  return {
    days,
    dateLabels,
    average: count > 0 ? total / count : 0,
    minValue: Number.isFinite(minValue) ? minValue : 0,
    maxValue: Number.isFinite(maxValue) ? maxValue : 0,
    peak,
    currentHour,
  }
}
