import { useNow } from '../hooks/useNow'
import {
  LUX_THRESHOLD,
  lightingStateForTime,
} from '../model/lightingSeries'

export function LightingHeaderReading() {
  const now = useNow(1000)
  const state = lightingStateForTime(now)
  const lux = Math.round(state.lux)
  const label = state.isOn ? 'ON' : 'OFF'

  return (
    <div
      className="panel-reading"
      aria-label={`Lights ${label} at ${lux} lux, threshold ${LUX_THRESHOLD} lux`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{label}</span>
          <span className="panel-reading__unit">{lux} lx</span>
        </span>
      </span>
    </div>
  )
}
