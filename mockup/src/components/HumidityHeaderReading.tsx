import { useNow } from '../hooks/useNow'
import { currentHumidity } from '../model/humiditySeries'

export function HumidityHeaderReading() {
  const now = useNow(1000)
  const value = currentHumidity(now)

  return (
    <div
      className="panel-reading"
      aria-label={`Current humidity ${value} percent`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{value}</span>
          <span className="panel-reading__unit">%</span>
        </span>
      </span>
    </div>
  )
}
