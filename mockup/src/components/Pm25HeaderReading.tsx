import { useNow } from '../hooks/useNow'
import { usePm25Debug } from '../hooks/usePm25Debug'
import { pm25ForTime } from '../model/pm25Series'

export function Pm25HeaderReading() {
  const now = useNow(1000)
  const debug = usePm25Debug()
  const liveValue = pm25ForTime(now)
  const value =
    debug.enabled && debug.manualValue !== null ? debug.manualValue : liveValue
  const displayValue = value.toFixed(1)

  return (
    <div
      className="panel-reading"
      aria-label={`Current PM2.5 concentration ${displayValue} micrograms per cubic meter`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{displayValue}</span>
          <span className="panel-reading__unit">µg/m³</span>
        </span>
      </span>
    </div>
  )
}
