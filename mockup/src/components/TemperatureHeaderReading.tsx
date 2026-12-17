import { useNow } from '../hooks/useNow'
import {
  averageSeriesUpToFraction,
  getTemperatureSeries,
  sampleSeriesAtFraction,
} from '../model/temperatureSeries'
import { jstDayFraction } from '../model/time'

export function TemperatureHeaderReading() {
  const now = useNow(1000)
  const fraction = jstDayFraction(now)
  const values = getTemperatureSeries().valuesByDay[0]
  const nowValue = sampleSeriesAtFraction(values, fraction).toFixed(1)
  const averageValue = averageSeriesUpToFraction(values, fraction).toFixed(1)

  return (
    <div
      className="panel-reading"
      aria-label={`Current temperature ${nowValue} degrees Celsius, average ${averageValue} degrees Celsius`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{nowValue}</span>
          <span className="panel-reading__unit">°C</span>
        </span>
      </span>
      <span className="panel-reading__item panel-reading__item--avg">
        <span className="panel-reading__label">avg</span>
        <span className="panel-reading__triangle" aria-hidden="true" />
        <span className="panel-reading__value">{averageValue}</span>
        <span className="panel-reading__unit">°C</span>
      </span>
    </div>
  )
}
