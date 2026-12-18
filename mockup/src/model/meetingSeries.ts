import { jstParts } from './time'

type MeetingSlot = readonly [startHour: number, endHour: number]

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

export const MEETING_SESSIONS: Readonly<Record<number, readonly MeetingSlot[]>> = {
  2: [[10.5, 12]],
  3: [[13, 14.5]],
  4: [[10, 11.5]],
  5: [[13, 15]],
}

function formatHour(value: number): string {
  const hours = Math.floor(value)
  const minutes = Math.round((value - hours) * 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function currentHour(now: Date): { parts: ReturnType<typeof jstParts>; hour: number } {
  const parts = jstParts(now)
  return {
    parts,
    hour: parts.hours + parts.minutes / 60 + parts.seconds / 3600 + 1 / 3600,
  }
}

export function meetingStatusForTime(now: Date): boolean {
  const { parts, hour } = currentHour(now)
  const sessions = MEETING_SESSIONS[WEEKDAY_INDEX[parts.weekday]]
  if (!sessions) return false
  return sessions.some(([start, end]) => hour >= start && hour < end)
}

export function meetingStartForTime(now: Date): string {
  const { parts, hour } = currentHour(now)
  const sessions = MEETING_SESSIONS[WEEKDAY_INDEX[parts.weekday]]
  if (!sessions) return ''
  const slot = sessions.find(([start, end]) => hour >= start && hour < end)
  return slot ? formatHour(slot[0]) : ''
}
