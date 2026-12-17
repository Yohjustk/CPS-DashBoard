import { useNow } from '../hooks/useNow'
import { useCo2Debug } from '../hooks/useCo2Debug'
import { co2ForTime } from '../model/co2Series'

export function Co2HeaderReading() {
  const now = useNow(1000)
  const debug = useCo2Debug()
  const liveValue = co2ForTime(now)
  const value = debug.enabled && debug.manualPpm !== null ? debug.manualPpm : liveValue

  return (
    <div
      className="panel-reading"
      aria-label={`Current CO2 concentration ${value} ppm`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{value}</span>
          <span className="panel-reading__unit">ppm</span>
        </span>
      </span>
    </div>
  )
}
