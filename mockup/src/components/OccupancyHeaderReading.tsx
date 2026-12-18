import { useNow } from '../hooks/useNow'
import {
  OCCUPANCY_CAPACITY,
  occupancyForTime,
} from '../model/occupancySeries'

export function OccupancyHeaderReading() {
  const now = useNow(1000)
  const count = occupancyForTime(now)

  return (
    <div
      className="panel-reading"
      aria-label={`Current occupancy ${count} of ${OCCUPANCY_CAPACITY} people`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{count}</span>
          <span className="panel-reading__unit">/ {OCCUPANCY_CAPACITY}人</span>
        </span>
      </span>
    </div>
  )
}
