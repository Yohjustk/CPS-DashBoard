import { useNow } from '../hooks/useNow'
import { formatTime, jstParts, utcParts } from '../model/time'

const WEEKDAYS = [
  { short: 'MON', full: 'Monday', title: 'Mon' },
  { short: 'TUE', full: 'Tuesday', title: 'Tue' },
  { short: 'WED', full: 'Wednesday', title: 'Wed' },
  { short: 'THU', full: 'Thursday', title: 'Thu' },
  { short: 'FRI', full: 'Friday', title: 'Fri' },
  { short: 'SAT', full: 'Saturday', title: 'Sat' },
  { short: 'SUN', full: 'Sunday', title: 'Sun' },
] as const

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function SchedulePanel() {
  const now = useNow(1000)
  const jst = jstParts(now)
  const utc = utcParts(now)

  const firstWeekday = new Date(Date.UTC(jst.year, jst.month - 1, 1)).getUTCDay()
  const leadingBlanks = (firstWeekday + 6) % 7
  const daysInMonth = new Date(Date.UTC(jst.year, jst.month, 0)).getUTCDate()
  const weekCount = Math.ceil((leadingBlanks + daysInMonth) / 7)

  const dateTitle = (day: number): string => {
    const weekdayIndex =
      (new Date(Date.UTC(jst.year, jst.month - 1, day)).getUTCDay() + 6) % 7
    return `${jst.year} / ${pad2(jst.month)} / ${pad2(day)} (${WEEKDAYS[weekdayIndex].title})`
  }

  const rows = Array.from({ length: weekCount }, (_, rowIndex) =>
    Array.from({ length: 7 }, (_, columnIndex) => {
      const day = rowIndex * 7 + columnIndex - leadingBlanks + 1
      return day >= 1 && day <= daysInMonth ? day : null
    }),
  )

  return (
    <>
      <p className="schedule-date">
        {`${jst.year} / ${pad2(jst.month)} / ${pad2(jst.day)} (${jst.weekday})`}
      </p>
      <div className="clocks" aria-live="off">
        <p className="clock">
          <span className="clock-label">JST</span>
          <span className="clock-sep">/</span>
          <span className="clock-time">{formatTime(jst)}</span>
        </p>
        <p className="clock">
          <span className="clock-label">UTC</span>
          <span className="clock-sep">/</span>
          <span className="clock-time">{formatTime(utc)}</span>
        </p>
      </div>
      <table className="schedule-table">
        <caption className="sr-only">
          {`Schedule calendar for ${jst.year} / ${pad2(jst.month)}`}
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday.short} scope="col" abbr={weekday.full}>
                {weekday.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((week, rowIndex) => (
            <tr key={rowIndex}>
              {week.map((day, columnIndex) => {
                if (day === null) {
                  return <td key={columnIndex} className="is-empty" />
                }
                const isToday = day === jst.day
                return (
                  <td key={columnIndex} className={isToday ? 'is-today' : undefined}>
                    <span
                      className="calendar-day"
                      aria-current={isToday ? 'date' : undefined}
                      title={dateTitle(day)}
                    >
                      {day}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
