const JST_OFFSET_MS = 9 * 60 * 60 * 1000

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

export type ClockParts = {
  year: number
  month: number
  day: number
  weekday: string
  hours: number
  minutes: number
  seconds: number
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function partsFromUtcDate(date: Date): ClockParts {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: WEEKDAYS[date.getUTCDay()],
    hours: date.getUTCHours(),
    minutes: date.getUTCMinutes(),
    seconds: date.getUTCSeconds(),
  }
}

export function jstParts(date: Date): ClockParts {
  return partsFromUtcDate(new Date(date.getTime() + JST_OFFSET_MS))
}

export function utcParts(date: Date): ClockParts {
  return partsFromUtcDate(date)
}

export function formatDate(parts: ClockParts): string {
  return `${parts.year} / ${pad2(parts.month)} / ${pad2(parts.day)} (${parts.weekday})`
}

export function formatDateShort(parts: ClockParts): string {
  return `${parts.year} / ${pad2(parts.month)} / ${pad2(parts.day)}`
}

export function formatTime(parts: ClockParts): string {
  return `${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`
}

export function jstDayFraction(date: Date): number {
  const jst = new Date(date.getTime() + JST_OFFSET_MS)
  const seconds =
    jst.getUTCHours() * 3600 +
    jst.getUTCMinutes() * 60 +
    jst.getUTCSeconds() +
    jst.getUTCMilliseconds() / 1000
  return seconds / 86400
}
