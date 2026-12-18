import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { formatTime, jstParts } from '../model/time'

const VISIBLE_LINES = 9
const TICK_MS = 1300

type LogLevel = 'INFO' | 'WARN' | 'OK'

type LogLine = {
  id: number
  time: string
  level: LogLevel
  message: string
}

type Template = (step: number) => { level: LogLevel; message: string }

function unit(step: number, salt: number): number {
  let h = Math.imul(step + 0x9e3779b9, 2654435761) ^ Math.imul(salt + 17, 40503)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  h ^= h >>> 13
  return ((h >>> 0) % 100000) / 100000
}

function between(
  step: number,
  salt: number,
  low: number,
  high: number,
  decimals: number,
): string {
  return (low + unit(step, salt) * (high - low)).toFixed(decimals)
}

const TEMPLATES: Template[] = [
  (step) => ({ level: 'OK', message: `sensor.temp       ${between(step, 1, 24.3, 25.1, 1)}C` }),
  (step) => ({ level: 'INFO', message: `sensor.humid      ${between(step, 2, 45.8, 51.4, 1)}%` }),
  (step) => ({ level: 'INFO', message: `sensor.co2        ${between(step, 3, 560, 720, 0)}ppm` }),
  (step) => ({ level: 'INFO', message: `sensor.pm25       ${between(step, 4, 5.8, 11.2, 1)}ug/m3` }),
  (step) => ({ level: 'INFO', message: `sensor.press      ${between(step, 5, 1012.0, 1014.2, 1)}hPa` }),
  (step) => ({ level: 'INFO', message: `vision.occupancy  count=${between(step, 6, 4, 8, 0)}` }),
  (step) => ({ level: 'OK', message: `trash.bin-a       fill=${between(step, 7, 62, 78, 0)}%` }),
  (step) => ({
    level: 'INFO',
    message: `light.zone-b      state=${unit(step, 8) > 0.25 ? 'on' : 'off'}`,
  }),
  (step) => ({
    level: 'INFO',
    message: `meeting.detect    state=${unit(step, 9) > 0.5 ? 'active' : 'idle'}`,
  }),
  () => ({ level: 'INFO', message: 'scan.frame        refreshed' }),
  () => ({ level: 'OK', message: 'schedule.sync     ok' }),
  () => ({ level: 'OK', message: 'telemetry.flush   9/9 ok' }),
  (step) => ({ level: 'WARN', message: `trash.bin-a       fill=${between(step, 10, 84, 93, 0)}% high` }),
  (step) => ({ level: 'WARN', message: `sensor.pm25       ${between(step, 11, 29.0, 34.0, 1)}ug/m3` }),
  (step) => ({ level: 'OK', message: `agent.poll        rtt=${between(step, 12, 18, 42, 0)}ms` }),
  () => ({ level: 'INFO', message: 'alert.check       none' }),
]

function makeLine(step: number, at: Date): LogLine {
  const template = TEMPLATES[step % TEMPLATES.length]
  const { level, message } = template(step)
  return {
    id: step,
    time: formatTime(jstParts(at)),
    level,
    message,
  }
}

function createInitialLines(): LogLine[] {
  const base = Date.now()
  return Array.from({ length: VISIBLE_LINES }, (_, index) =>
    makeLine(
      index,
      new Date(base - (VISIBLE_LINES - 1 - index) * TICK_MS),
    ),
  )
}

export function LogFeed() {
  const reducedMotion = useReducedMotion()
  const [lines, setLines] = useState<LogLine[]>(createInitialLines)
  const stepRef = useRef(VISIBLE_LINES)

  useEffect(() => {
    if (reducedMotion) return
    const id = window.setInterval(() => {
      const step = stepRef.current
      stepRef.current += 1
      setLines((previous) => [
        ...previous.slice(1),
        makeLine(step, new Date()),
      ])
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [reducedMotion])

  return (
    <div
      className="terminal-log"
      role="log"
      aria-live="off"
      aria-label="System log, dummy stream"
    >
      {lines.map((line) => (
        <p
          key={line.id}
          className={`terminal-log__line terminal-log__line--${line.level.toLowerCase()}`}
        >
          <span className="terminal-log__time">{line.time}</span>
          <span className="terminal-log__level">{line.level}</span>
          <span className="terminal-log__msg">{line.message}</span>
        </p>
      ))}
    </div>
  )
}
