import { useNow } from '../hooks/useNow'
import { trashStatusForTime } from '../model/trashSeries'

export function TrashHeaderReading() {
  const now = useNow(1000)
  const status = trashStatusForTime(now)

  return (
    <div
      className="panel-reading"
      aria-label={`Burnable bin ${status.burnable.fillPercent} percent full. Non-burnable bin ${status.nonBurnable.fillPercent} percent full.`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">burn</span>
          <span className="panel-reading__value">
            {status.burnable.fillPercent}
          </span>
          <span className="panel-reading__unit">%</span>
        </span>
      </span>
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">non-burn</span>
          <span className="panel-reading__value">
            {status.nonBurnable.fillPercent}
          </span>
          <span className="panel-reading__unit">%</span>
        </span>
      </span>
    </div>
  )
}
