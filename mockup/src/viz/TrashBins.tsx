import { useNow } from '../hooks/useNow'
import {
  trashStatusForTime,
  type TrashBinReading,
} from '../model/trashSeries'

const FLAME_PATH =
  'M13.1 2.2c.3 3 2.8 4.5 4 7 1.2 2.4.9 5.5-1.2 7.7-2.3 2.5-6.5 2.8-9.1.5-2.5-2.2-3.1-5.7-1.4-8.7 1-1.8 2.9-2.9 4-4.8.8-1.3 1.1-2.3 1.2-3.5.9.4 1.8.8 2.5 1.8Z'
const INNER_FLAME_PATH =
  'M12.4 12.1c1.3 1.6 2.1 2.8 1.5 4.3-.5 1.3-2.7 1.5-3.5.3-.8-1.3.3-2.5 1-4.6Z'

const VIEW_WIDTH = 270
const VIEW_HEIGHT = 245
const LEFT_AXIS_SPACE = 34
const HALF_WIDTH = 115
const CENTER_X = LEFT_AXIS_SPACE + HALF_WIDTH
const DEPTH_DROP = 42
const BOX_HEIGHT = 140
const TOP_Y = 8
const TOP_BACK = { x: CENTER_X, y: TOP_Y }
const TOP_LEFT = {
  x: LEFT_AXIS_SPACE,
  y: TOP_Y + DEPTH_DROP,
}
const TOP_RIGHT = {
  x: LEFT_AXIS_SPACE + HALF_WIDTH * 2,
  y: TOP_Y + DEPTH_DROP,
}
const TOP_FRONT = {
  x: CENTER_X,
  y: TOP_Y + DEPTH_DROP * 2,
}
const BOTTOM_LEFT = {
  x: LEFT_AXIS_SPACE,
  y: TOP_LEFT.y + BOX_HEIGHT,
}
const BOTTOM_RIGHT = {
  x: TOP_RIGHT.x,
  y: TOP_RIGHT.y + BOX_HEIGHT,
}
const BOTTOM_FRONT = {
  x: CENTER_X,
  y: TOP_FRONT.y + BOX_HEIGHT,
}
const SCALE_PERCENTS = [100, 50, 0] as const
const OUTLINE_PATH = `M ${TOP_BACK.x} ${TOP_BACK.y} L ${TOP_LEFT.x} ${TOP_LEFT.y} L ${TOP_FRONT.x} ${TOP_FRONT.y} L ${TOP_RIGHT.x} ${TOP_RIGHT.y} Z M ${TOP_LEFT.x} ${TOP_LEFT.y} V ${BOTTOM_LEFT.y} L ${BOTTOM_FRONT.x} ${BOTTOM_FRONT.y} L ${BOTTOM_RIGHT.x} ${BOTTOM_RIGHT.y} V ${TOP_RIGHT.y} M ${TOP_FRONT.x} ${TOP_FRONT.y} V ${BOTTOM_FRONT.y}`

type BinKind = 'burnable' | 'nonBurnable'

function KindIcon({ kind }: { kind: BinKind }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={FLAME_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {kind === 'burnable' ? (
        <path d={INNER_FLAME_PATH} fill="currentColor" />
      ) : (
        <path
          d="M4.2 3.8 19.8 19.4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}

function points(coords: Array<{ x: number; y: number }>): string {
  return coords.map((point) => `${point.x},${point.y}`).join(' ')
}

function BinGraphic({
  fillPercent,
  kind,
}: {
  fillPercent: number
  kind: BinKind
}) {
  const ratio = Math.min(100, Math.max(0, fillPercent)) / 100
  const lift = BOX_HEIGHT * ratio
  const fillBack = { x: TOP_BACK.x, y: TOP_BACK.y + BOX_HEIGHT - lift }
  const fillLeft = { x: TOP_LEFT.x, y: BOTTOM_LEFT.y - lift }
  const fillRight = { x: TOP_RIGHT.x, y: BOTTOM_RIGHT.y - lift }
  const fillFront = { x: TOP_FRONT.x, y: BOTTOM_FRONT.y - lift }
  const patternId = `trash-dots-${kind}`

  return (
    <svg
      className="trash-bin__svg"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={patternId}
          width="7.5"
          height="7.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <circle className="trash-bin__dot" cx="3.75" cy="3.75" r="1.25" />
        </pattern>
      </defs>

      {ratio > 0 ? (
        <g>
          <polygon
            className="trash-bin__fill-side"
            fill={`url(#${patternId})`}
            points={points([fillLeft, fillFront, BOTTOM_FRONT, BOTTOM_LEFT])}
          />
          <polygon
            className="trash-bin__fill-side"
            fill={`url(#${patternId})`}
            points={points([fillRight, fillFront, BOTTOM_FRONT, BOTTOM_RIGHT])}
          />
          <polygon
            className="trash-bin__fill-top"
            fill={`url(#${patternId})`}
            points={points([fillBack, fillRight, fillFront, fillLeft])}
          />
        </g>
      ) : null}

      <g className="trash-bin__scale">
        <text
          className="trash-bin__scale-unit"
          x={TOP_LEFT.x - 11}
          y={TOP_LEFT.y - 15}
          textAnchor="end"
        >
          %
        </text>
        {SCALE_PERCENTS.map((percent) => {
          const y = BOTTOM_LEFT.y - (percent / 100) * BOX_HEIGHT
          return (
            <g key={percent}>
              <line
                className="trash-bin__scale-tick"
                x1={TOP_LEFT.x - 8}
                y1={y}
                x2={TOP_LEFT.x}
                y2={y}
              />
              <text
                className="trash-bin__scale-label"
                x={TOP_LEFT.x - 11}
                y={y + 3.6}
                textAnchor="end"
              >
                {percent}
              </text>
            </g>
          )
        })}
      </g>

      <path className="trash-bin__outline" d={OUTLINE_PATH} />
    </svg>
  )
}

type TrashBinProps = {
  reading: TrashBinReading
  kind: BinKind
}

function TrashBin({ reading, kind }: TrashBinProps) {
  return (
    <article className={`trash-bin trash-bin--${kind}`}>
      <BinGraphic fillPercent={reading.fillPercent} kind={kind} />

      <footer className="trash-bin__meta">
        <span className="trash-bin__icon" aria-hidden="true">
          <KindIcon kind={kind} />
        </span>
        <span className="trash-bin__fill">
          <span className="trash-bin__fill-label">cap</span>
          <span className="trash-bin__fill-value">{reading.fillPercent}</span>
          <span className="trash-bin__fill-unit">%</span>
        </span>
      </footer>
    </article>
  )
}

export function TrashBins() {
  const now = useNow(1000)
  const status = trashStatusForTime(now)

  return (
    <div
      className="trash-status"
      role="img"
      aria-label={`Trash bin capacity. Burnable bin ${status.burnable.fillPercent} percent full. Non-burnable bin ${status.nonBurnable.fillPercent} percent full.`}
    >
      <div className="trash-bins">
        <TrashBin reading={status.burnable} kind="burnable" />
        <TrashBin reading={status.nonBurnable} kind="nonBurnable" />
      </div>
    </div>
  )
}
