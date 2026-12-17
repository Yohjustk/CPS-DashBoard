import { useNow } from '../hooks/useNow'
import { buildPressureGrid } from '../model/pressureSeries'

export function PressureHeaderReading() {
  const now = useNow(1000)
  const cells = buildPressureGrid(now)
  const available = cells.filter(
    (cell): cell is typeof cell & { value: number } => cell.value !== null,
  )
  const latest =
    cells.find((cell) => cell.isLatest)?.value ?? available[0]?.value ?? 1013
  const average =
    available.reduce((total, cell) => total + cell.value, 0) /
    Math.max(1, available.length)
  const nowValue = latest.toFixed(1)
  const averageValue = average.toFixed(1)

  return (
    <div
      className="panel-reading"
      aria-label={`Current pressure ${nowValue} hectopascals, recent average ${averageValue} hectopascals`}
    >
      <span className="panel-reading__item">
        <span className="panel-reading__now-part">
          <span className="panel-reading__label">now</span>
          <span className="panel-reading__value">{nowValue}</span>
          <span className="panel-reading__unit">hPa</span>
        </span>
      </span>
      <span className="panel-reading__item panel-reading__item--avg">
        <span className="panel-reading__label">avg</span>
        <span className="panel-reading__triangle" aria-hidden="true" />
        <span className="panel-reading__value">{averageValue}</span>
        <span className="panel-reading__unit">hPa</span>
      </span>
    </div>
  )
}
