import { useMemo } from 'react'
import {
  HUMIDITY_HOUR_LABELS,
  HUMIDITY_MONTH_LABELS,
  buildHumidityBands,
} from '../model/humiditySeries'
import { jstParts } from '../model/time'

const LEVELS = [0, 1, 2, 3, 4] as const

export function HumidityHeatmap() {
  const now = new Date()
  const parts = jstParts(now)
  const dayKey = `${parts.year}-${parts.month}-${parts.day}`
  const data = useMemo(() => buildHumidityBands(new Date()), [dayKey])

  const colorForValue = (value: number): string => {
    const span = data.maxValue - data.minValue
    const ratio = span > 0 ? (value - data.minValue) / span : 0.5
    const gray = Math.round(28 + 220 * Math.min(1, Math.max(0, ratio)))
    return `rgb(${gray}, ${gray}, ${gray})`
  }

  const gradientForDay = (day: (typeof data.days)[number]): string => {
    const stops: string[] = []
    const first = day.values[0]
    if (first === null) return 'transparent'
    stops.push(`${colorForValue(first)} 0%`)
    for (let hour = 0; hour <= day.lastHour; hour += 1) {
      const value = day.values[hour]
      if (value === null) continue
      const position = (((hour + 0.5) / 24) * 100).toFixed(3)
      stops.push(`${colorForValue(value)} ${position}%`)
    }
    const endValue = day.values[day.lastHour]
    if (endValue === null) return 'transparent'
    if (day.lastHour < 23) {
      const cutoff = (((day.lastHour + 1) / 24) * 100).toFixed(3)
      stops.push(`${colorForValue(endValue)} ${cutoff}%`)
      stops.push(`rgba(0, 0, 0, 0) ${cutoff}%`)
    } else {
      stops.push(`${colorForValue(endValue)} 100%`)
    }
    return `linear-gradient(to bottom, ${stops.join(', ')})`
  }

  const peak = data.peak
  const peakDate = peak ? new Date(peak.dateMs) : null
  const peakLabel =
    peak && peakDate
      ? `${HUMIDITY_MONTH_LABELS[peakDate.getUTCMonth()]} ${peakDate.getUTCDate()} ${String(peak.hourIndex).padStart(2, '0')}:00`
      : '—'

  return (
    <div
      className="humidity-heatmap"
      role="img"
      aria-label={`Hourly humidity bands for the last ${data.days.length} days. Average ${Math.round(data.average)} percent, wettest hour ${peak ? `${peak.value} percent` : 'none'}.`}
    >
      <div className="humidity-chart">
        <div className="humidity-dates">
          <div
            className="humidity-dates__grid"
            style={{
              gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))`,
            }}
          >
            {data.dateLabels.map((label) => (
              <span
                key={`${label.label}-${label.startIndex}`}
                style={{
                  gridColumn: `${label.startIndex + 1} / span ${label.span}`,
                }}
              >
                {label.label}
              </span>
            ))}
          </div>
        </div>

        <div className="humidity-plot">
          <div className="humidity-hours" aria-hidden="true">
            {HUMIDITY_HOUR_LABELS.map((hour) => (
              <span
                key={hour}
                className="humidity-hour-label"
                style={{
                  top: `${(((hour + 0.5) / 24) * 100).toFixed(3)}%`,
                }}
              >
                {`${hour}h`}
              </span>
            ))}
          </div>
          <div
            className="humidity-bands"
            style={{
              gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))`,
            }}
          >
            {data.days.map((day) => {
              const date = new Date(day.dateMs)
              const month = String(date.getUTCMonth() + 1).padStart(2, '0')
              const dateLabel = `${month}/${String(date.getUTCDate()).padStart(2, '0')}`
              const cutoff = ((day.lastHour + 1) / 24) * 100
              let alignClass = ''
              if (day.dayColumn <= 1) alignClass = ' humidity-tooltip--start'
              else if (day.dayColumn >= data.days.length - 2)
                alignClass = ' humidity-tooltip--end'
              return (
                <div
                  key={day.key}
                  className="humidity-band"
                  style={{ background: gradientForDay(day) }}
                >
                  {day.isToday ? (
                    <span
                      className="humidity-band__cutoff"
                      style={{ top: `${cutoff.toFixed(3)}%` }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <div className={`humidity-tooltip${alignClass}`} role="tooltip">
                    <span className="humidity-tooltip__date">
                      {dateLabel}
                    </span>
                    <span className="humidity-tooltip__stats">
                      <span className="humidity-tooltip__stat">
                        <span className="humidity-tooltip__label">avg</span>
                        <strong>{`${Math.round(day.average)}%`}</strong>
                      </span>
                      <span className="humidity-tooltip__stat">
                        <span className="humidity-tooltip__label">max</span>
                        <strong>{`${day.max}%`}</strong>
                      </span>
                      <span className="humidity-tooltip__stat">
                        <span className="humidity-tooltip__label">min</span>
                        <strong>{`${day.min}%`}</strong>
                      </span>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="humidity-foot">
        <span className="humidity-summary">
          {`Avg ${Math.round(data.average)}% · ${data.days.length} days · peak ${peakLabel} (${peak ? peak.value : 0}%)`}
        </span>
        <span className="humidity-legend">
          <span>{`${Math.round(data.minValue)}%`}</span>
          <span className="humidity-swatches">
            {LEVELS.map((level) => (
              <span
                key={level}
                className={`humidity-swatch humidity-swatch--level-${level}`}
              />
            ))}
          </span>
          <span>{`${Math.round(data.maxValue)}%`}</span>
        </span>
      </div>
    </div>
  )
}
