import { useNow } from '../hooks/useNow'
import {
  CO2_LIMIT_PPM,
  CO2_WARNING_PPM,
  co2ForTime,
} from '../model/co2Series'
import { setCo2ManualPpm, useCo2Debug } from '../hooks/useCo2Debug'

const VIEW_WIDTH = 500
const VIEW_HEIGHT = 293
const CENTER_X = 250
const TOP = 16
const OUTER_RADIUS = 116
const WARNING_RADIUS =
  OUTER_RADIUS * Math.sqrt(CO2_WARNING_PPM / CO2_LIMIT_PPM)

const AXIS_X = 64
const AXIS_TOP = TOP
const AXIS_BOTTOM = TOP + OUTER_RADIUS * 2
const AXIS_TICK_START = 54
const AXIS_LABEL_X = 48
const CONTENT_SHIFT_X = 55.37

const AXIS_TICKS = [
  { value: 0 },
  { value: 400 },
  { value: CO2_WARNING_PPM, name: 'CAUTION' },
  { value: CO2_LIMIT_PPM, name: '!DANGER!' },
]

const DIAL_TICK_ANGLES = [-45, 0, 45, 90, 135, 180, 225]
const DOT_SPACING = 6.5

function axisY(ppm: number): number {
  const ratio = Math.min(1, Math.max(0, ppm / CO2_LIMIT_PPM))
  return AXIS_TOP + (AXIS_BOTTOM - AXIS_TOP) * Math.sqrt(ratio)
}

export function Co2Rings() {
  const now = useNow(1000)
  const debug = useCo2Debug()
  const liveValue = co2ForTime(now)
  const value = debug.enabled && debug.manualPpm !== null ? debug.manualPpm : liveValue

  const currentRatio = Math.min(1, Math.max(0, value / CO2_LIMIT_PPM))
  const currentRadius = OUTER_RADIUS * Math.sqrt(currentRatio)
  const dotRadius = 0.7 + Math.pow(currentRatio, 1.25) * 2.2
  const dotOpacity = 0.72 + currentRatio * 0.2

  const outerCy = TOP + OUTER_RADIUS
  const warningCy = TOP + WARNING_RADIUS
  const currentCy = TOP + currentRadius
  const centerRadius = currentRadius * 0.52
  const currentAxisY = axisY(value)

  const alertState =
    value >= CO2_LIMIT_PPM
      ? 'danger'
      : value >= CO2_WARNING_PPM
        ? 'caution'
        : 'normal'
  const rootClass = `co2-rings${debug.enabled ? ' co2-rings--debug' : ''}${
    alertState === 'caution' ? ' is-caution' : ''
  }${alertState === 'danger' ? ' is-danger' : ''}`

  return (
    <div
      className={rootClass}
      role="img"
      aria-label={`CO2 concentration ${value} ppm. Caution zone starts at ${CO2_WARNING_PPM} ppm and the limit is ${CO2_LIMIT_PPM} ppm.`}
    >
      <svg
        className="co2-rings__svg"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="co2-dot-grid"
            width={DOT_SPACING}
            height={DOT_SPACING}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <circle
              className="co2-dot"
              cx={DOT_SPACING / 2}
              cy={DOT_SPACING / 2}
              r={dotRadius}
              fill={`rgba(255, 255, 255, ${dotOpacity.toFixed(2)})`}
            />
          </pattern>
        </defs>

        <g transform={`translate(${CONTENT_SHIFT_X} 0)`}>
          <g className="co2-axis">
            <line
              x1={AXIS_X}
              y1={AXIS_TOP}
              x2={AXIS_X}
              y2={AXIS_BOTTOM}
              className="co2-axis__line"
            />
            {AXIS_TICKS.map((tick) => {
              const y = axisY(tick.value)
              return (
                <g key={tick.value}>
                  <line
                    x1={AXIS_TICK_START}
                    y1={y}
                    x2={AXIS_X}
                    y2={y}
                    className="co2-axis__tick"
                  />
                  <text
                    x={AXIS_LABEL_X}
                    y={y + 4}
                    textAnchor="end"
                    className="co2-axis__label"
                  >
                    {tick.value}
                  </text>
                  {tick.name ? (
                    <text
                      x={AXIS_LABEL_X}
                      y={y + 15}
                      textAnchor="end"
                      className="co2-axis__name"
                    >
                      {tick.name}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </g>

          <g className="co2-circle-layer">
            <circle
              cx={CENTER_X}
              cy={outerCy}
              r={OUTER_RADIUS}
              className="co2-ring co2-ring--limit"
            />
            <g
              className="co2-danger-spin"
              style={{ transformOrigin: `${CENTER_X}px ${outerCy}px` }}
            >
              {DIAL_TICK_ANGLES.map((angle) => {
                const radians = (angle * Math.PI) / 180
                const cos = Math.cos(radians)
                const sin = Math.sin(radians)
                return (
                  <line
                    key={angle}
                    x1={CENTER_X + cos * (OUTER_RADIUS + 3.5)}
                    y1={outerCy + sin * (OUTER_RADIUS + 3.5)}
                    x2={CENTER_X + cos * (OUTER_RADIUS + 11)}
                    y2={outerCy + sin * (OUTER_RADIUS + 11)}
                    className="co2-dial-tick"
                  />
                )
              })}
            </g>
            <circle
              cx={CENTER_X}
              cy={warningCy}
              r={WARNING_RADIUS}
              className="co2-ring co2-ring--warn"
            />
            <circle
              cx={CENTER_X}
              cy={currentCy}
              r={currentRadius}
              className="co2-disc co2-danger-pattern"
              style={{ transformOrigin: `${CENTER_X}px ${currentCy}px` }}
              fill="url(#co2-dot-grid)"
            />
            <circle
              cx={CENTER_X}
              cy={currentCy}
              r={centerRadius}
              className="co2-disc__center co2-danger-beat"
              style={{ transformOrigin: `${CENTER_X}px ${currentCy}px` }}
            />
            <text
              x={CENTER_X}
              y={currentCy + 5}
              textAnchor="middle"
              className="co2-disc__value"
            >
              {value}
            </text>
            <text
              x={CENTER_X}
              y={currentCy + 18}
              textAnchor="middle"
              className="co2-disc__unit"
            >
              PPM
            </text>
            <circle
              cx={CENTER_X}
              cy={TOP}
              r="5.2"
              className="co2-top-marker co2-danger-marker"
              style={{ transformOrigin: `${CENTER_X}px ${TOP}px` }}
            />
          </g>

          <line
            x1={AXIS_X}
            y1={currentAxisY}
            x2={CENTER_X}
            y2={currentAxisY}
            className="co2-current__line"
          />
          <circle
            cx={AXIS_X}
            cy={currentAxisY}
            r="3.6"
            className="co2-current__dot"
          />
        </g>
      </svg>

      {debug.enabled ? (
        <label className="co2-debug">
          <span className="co2-debug__label">debug · ppm</span>
          <input
            className="co2-debug__slider"
            type="range"
            min={300}
            max={1400}
            step={10}
            value={debug.manualPpm ?? Math.round(liveValue)}
            onChange={(event) => setCo2ManualPpm(Number(event.target.value))}
            aria-label="Debug CO2 ppm override"
          />
          <output className="co2-debug__value">{value}</output>
        </label>
      ) : null}
    </div>
  )
}
