import { useNow } from '../hooks/useNow'
import { meetingStatusForTime } from '../model/meetingSeries'

export function MeetingHeaderReading() {
  const now = useNow(1000)
  const active = meetingStatusForTime(now)

  return (
    <div
      className="panel-reading"
      aria-label={
        active
          ? 'CPSLab meeting is in session'
          : 'No CPSLab meeting is in session'
      }
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{active ? 'ACTIVE' : 'IDLE'}</span>
        </span>
      </span>
    </div>
  )
}
