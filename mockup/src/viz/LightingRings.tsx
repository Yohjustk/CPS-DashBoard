import { useMemo } from 'react'
import { useNow } from '../hooks/useNow'
import { jstParts } from '../model/time'
import {
  LUX_DISPLAY_MAX,
  LUX_THRESHOLD,
  buildLightingHistory,
  lightingStateForTime,
  type LightingOnInterval,
} from '../model/lightingSeries'

const VIEW_WIDTH = 500
const VIEW_HEIGHT = 293
const CENTER_X = 250
const CENTER_Y = 146.5
const OUTER_RADIUS = 105
const RING_STROKE = 13
const INNER_RADIUS = 46
const LUX_RADIUS_MIN = 59
const LUX_RADIUS_MAX = 86
const TICK_RADIUS_START = OUTER_RADIUS + RING_STROKE / 2 + 1.5
const TICK_RADIUS_END = 119
const TOP_LABEL_Y = 15.5
const BOTTOM_LABEL_Y = 282
const SIDE_LABEL_OFFSET = 126

function clockAngle(hour: number): number {
  return -Math.PI / 2 + (hour / 24) * Math.PI * 2
}

function polar(radius: number, angle: number): [number, number] {
  return [
    CENTER_X + radius * Math.cos(angle),
    CENTER_Y + radius * Math.sin(angle),
  ]
}

function radiusForLux(lux: number): number {
  const ratio = Math.min(1, Math.max(0, lux / LUX_DISPLAY_MAX))
  return LUX_RADIUS_MIN + ratio * (LUX_RADIUS_MAX - LUX_RADIUS_MIN)
}

function formatHourMinute(hour: number): string {
  const totalMinutes = Math.round((((hour % 24) + 24) % 24) * 60)
  const hours = Math.floor(totalMinutes / 60) % 24
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

function stateSinceHour(
  isOn: boolean,
  nowHour: number,
  intervals: LightingOnInterval[],
): number | null {
  const hour = ((nowHour % 24) + 24) % 24
  if (isOn) {
    for (const interval of intervals) {
      if (hour >= interval.startHour && hour <= interval.endHour) {
        return interval.startHour % 24
      }
      if (
        hour + 24 >= interval.startHour &&
        hour + 24 <= interval.endHour
      ) {
        return interval.startHour % 24
      }
    }
    return null
  }

  let candidate: number | null = null
  let best = -Infinity
  for (const interval of intervals) {
    const end = ((interval.endHour % 24) + 24) % 24
    let diff = hour - end
    if (diff < 0) diff += 24
    if (diff > 0 && diff > best) {
      best = diff
      candidate = end
    }
  }
  return candidate
}

function onArcPath(interval: LightingOnInterval): string {
  const startAngle = clockAngle(interval.startHour)
  const endAngle = clockAngle(interval.endHour)
  const [x1, y1] = polar(OUTER_RADIUS, startAngle)
  const [x2, y2] = polar(OUTER_RADIUS, endAngle)
  const largeArc = interval.endHour - interval.startHour > 12 ? 1 : 0
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

export function LightingRings() {
  const now = useNow(1000)
  const state = lightingStateForTime(now)
  const history = useMemo(() => buildLightingHistory(now), [now])
  const lux = Math.round(state.lux)
  const stateLabel = state.isOn ? 'ON' : 'OFF'

  const luxPath = useMemo(() => {
    const points = history.samples.map((sample) => {
      const angle = clockAngle(sample.clockHour)
      const [x, y] = polar(radiusForLux(sample.lux), angle)
      return `${x.toFixed(2)} ${y.toFixed(2)}`
    })
    return `M ${points.join(' L ')} Z`
  }, [history])

  const hasFullOnRing = history.onIntervals.some(
    (interval) => interval.endHour - interval.startHour >= 24 - 1e-4,
  )
  const onHours = Math.min(
    24,
    history.onIntervals.reduce(
      (total, interval) =>
        total + Math.max(0, interval.endHour - interval.startHour),
      0,
    ),
  )
  const offHours = Math.max(0, 24 - onHours)
  const thresholdRadius = radiusForLux(LUX_THRESHOLD)

  const parts = jstParts(now)
  const nowHour = parts.hours + parts.minutes / 60 + parts.seconds / 3600
  const sinceHour = stateSinceHour(
    state.isOn,
    nowHour,
    history.onIntervals,
  )
  const sinceLabel = `${state.isOn ? 'ON' : 'OFF'} SINCE`
  const sinceText = sinceHour === null ? '--:--' : formatHourMinute(sinceHour)
  const nowAngle = clockAngle(nowHour)
  const [pointerX1, pointerY1] = polar(INNER_RADIUS + 4, nowAngle)
  const [pointerX2, pointerY2] = polar(
    OUTER_RADIUS - RING_STROKE / 2 - 3,
    nowAngle,
  )

  return (
    <div
      className={`lighting-rings ${state.isOn ? 'is-on' : 'is-off'}`}
      role="img"
      aria-label={`Lights ${stateLabel} at ${lux} lux, threshold ${LUX_THRESHOLD} lux. The outer ring shows ON/OFF detection history over 24 hours, the dotted middle ring shows lux changes, and the center disc shows the current detection state.`}
    >
      {state.isOn ? (
        <div className="lighting-rings__background" aria-hidden="true">
          <span className="lighting-rings__background-band" />
          <span className="lighting-rings__background-oval" />
        </div>
      ) : null}

      <div className="lighting-rings__stage">
        <svg
          className="lighting-rings__svg"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
        <circle
          className="lighting-rings__track"
          cx={CENTER_X}
          cy={CENTER_Y}
          r={OUTER_RADIUS}
        />

        {hasFullOnRing ? (
          <circle
            className="lighting-rings__on"
            cx={CENTER_X}
            cy={CENTER_Y}
            r={OUTER_RADIUS}
          />
        ) : (
          history.onIntervals.map((interval, index) => (
            <path
              key={`${interval.startHour}-${interval.endHour}-${index}`}
              className="lighting-rings__on"
              d={onArcPath(interval)}
            />
          ))
        )}

        <circle
          className="lighting-rings__threshold"
          cx={CENTER_X}
          cy={CENTER_Y}
          r={thresholdRadius}
        />
        <path className="lighting-rings__lux" d={luxPath} />

        <line
          className="lighting-rings__now-line"
          x1={pointerX1}
          y1={pointerY1}
          x2={pointerX2}
          y2={pointerY2}
        />

        {Array.from({ length: 24 }, (_, hour) => {
          const major = hour % 6 === 0
          const start = major ? TICK_RADIUS_START : TICK_RADIUS_END - 3
          const end = TICK_RADIUS_END
          const [tx1, ty1] = polar(start, clockAngle(hour))
          const [tx2, ty2] = polar(end, clockAngle(hour))
          return (
            <line
              key={`tick-${hour}`}
              className={`lighting-rings__tick${
                major ? ' is-major' : ''
              }`}
              x1={tx1}
              y1={ty1}
              x2={tx2}
              y2={ty2}
            />
          )
        })}

        <text
          className="lighting-rings__time-label"
          x={CENTER_X}
          y={TOP_LABEL_Y}
          textAnchor="middle"
        >
          24h
        </text>
        <text
          className="lighting-rings__time-label"
          x={CENTER_X + SIDE_LABEL_OFFSET}
          y={CENTER_Y}
          textAnchor="start"
          dominantBaseline="central"
        >
          6h
        </text>
        <text
          className="lighting-rings__time-label"
          x={CENTER_X}
          y={BOTTOM_LABEL_Y}
          textAnchor="middle"
        >
          12h
        </text>
        <text
          className="lighting-rings__time-label"
          x={CENTER_X - SIDE_LABEL_OFFSET}
          y={CENTER_Y}
          textAnchor="end"
          dominantBaseline="central"
        >
          18h
        </text>

        <circle
          className="lighting-rings__disc"
          cx={CENTER_X}
          cy={CENTER_Y}
          r={INNER_RADIUS}
        />
        <text
          className="lighting-rings__state"
          x={CENTER_X}
          y={CENTER_Y - 2}
          textAnchor="middle"
        >
          {stateLabel}
        </text>
        <text
          className="lighting-rings__current-lux"
          x={CENTER_X}
          y={CENTER_Y + 20}
          textAnchor="middle"
        >
          {lux} lx
        </text>

        <g className="lighting-rings__key">
          <text className="lighting-rings__side-head" x={6} y={103}>
            RINGS
          </text>
          <line
            className="lighting-rings__key-on"
            x1={6}
            y1={117}
            x2={26}
            y2={117}
          />
          <text className="lighting-rings__side-text" x={32} y={120.5}>
            ON
          </text>
          <line
            className="lighting-rings__key-off"
            x1={6}
            y1={134}
            x2={26}
            y2={134}
          />
          <text className="lighting-rings__side-text" x={32} y={137.5}>
            OFF
          </text>
          <line
            className="lighting-rings__key-lux"
            x1={6}
            y1={151}
            x2={26}
            y2={151}
          />
          <text className="lighting-rings__side-text" x={32} y={154.5}>
            LUX 0–800 lx
          </text>
          <line
            className="lighting-rings__key-threshold"
            x1={6}
            y1={168}
            x2={26}
            y2={168}
          />
          <text className="lighting-rings__side-text" x={32} y={171.5}>
            TH {LUX_THRESHOLD} lx
          </text>
        </g>

        <g className="lighting-rings__summary">
          <text
            className="lighting-rings__side-head"
            x={486}
            y={103}
            textAnchor="end"
          >
            24H SUMMARY
          </text>
          <text className="lighting-rings__side-label" x={398} y={122}>
            ON TIME
          </text>
          <text
            className="lighting-rings__side-value"
            x={486}
            y={122}
            textAnchor="end"
          >
            {onHours.toFixed(1)} h
          </text>
          <text className="lighting-rings__side-label" x={398} y={139}>
            OFF TIME
          </text>
          <text
            className="lighting-rings__side-value"
            x={486}
            y={139}
            textAnchor="end"
          >
            {offHours.toFixed(1)} h
          </text>
          <text className="lighting-rings__side-label" x={398} y={156}>
            THRESHOLD
          </text>
          <text
            className="lighting-rings__side-value"
            x={486}
            y={156}
            textAnchor="end"
          >
            {LUX_THRESHOLD} lx
          </text>
          <text className="lighting-rings__side-label" x={398} y={173}>
            {sinceLabel}
          </text>
          <text
            className="lighting-rings__side-value"
            x={486}
            y={173}
            textAnchor="end"
          >
            {sinceText}
          </text>
        </g>
        </svg>
      </div>
    </div>
  )
}
