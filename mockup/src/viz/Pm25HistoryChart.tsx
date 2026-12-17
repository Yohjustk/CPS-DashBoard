import {
  PM25_HISTORY_HOURS,
  PM25_LIMIT,
  PM25_WARNING,
} from '../model/pm25Series'

const VIEW_WIDTH = 500
const VIEW_HEIGHT = 293
const CHART_LEFT = 18
const CHART_RIGHT = VIEW_WIDTH - 18
const CHART_TOP = 18
const CHART_BOTTOM = 246

type Pm25HistoryChartProps = {
  values: number[]
}

export function Pm25HistoryChart({ values }: Pm25HistoryChartProps) {
  const first = values[0] ?? 0
  const last = values[values.length - 1] ?? 0
  let min = Math.min(first, last)
  let max = Math.max(first, last)
  for (const value of values) {
    if (value < min) min = value
    if (value > max) max = value
  }
  const rawSpan = max - min
  const span = Math.max(1, rawSpan)
  const yMin = Math.max(0, min - span * 0.28)
  const yMax = max + span * 0.28
  const yRange = Math.max(0.1, yMax - yMin)

  const path = values
    .map((value, index) => {
      const ratioX = values.length > 1 ? index / (values.length - 1) : 1
      const ratioY = Math.min(1, Math.max(0, (value - yMin) / yRange))
      const x = CHART_LEFT + (CHART_RIGHT - CHART_LEFT) * ratioX
      const y = CHART_BOTTOM - (CHART_BOTTOM - CHART_TOP) * ratioY
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <div className="pm25-history" aria-hidden="true">
      <svg
        className="pm25-history__svg"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <path className="pm25-history__line" d={path} />
      </svg>
      <span className="pm25-history__label pm25-history__label--start">
        −{PM25_HISTORY_HOURS}h
      </span>
      <span className="pm25-history__label pm25-history__label--end">
        now
      </span>
      <div className="pm25-thresholds">
        <span className="pm25-thresholds__item pm25-thresholds__item--caution">
          CAUTION {PM25_WARNING}
        </span>
        <span className="pm25-thresholds__item pm25-thresholds__item--danger">
          !DANGER! {PM25_LIMIT}
        </span>
      </div>
    </div>
  )
}
