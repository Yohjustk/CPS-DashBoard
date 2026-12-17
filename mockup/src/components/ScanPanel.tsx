import { useEffect, useRef, useState } from 'react'
import scanFrame from '../assets/scan-frame.jpg'
import { formatDateShort, formatTime, utcParts } from '../model/time'

export function ScanPanel() {
  const [capturedAt, setCapturedAt] = useState(() => new Date())
  const [flashing, setFlashing] = useState(false)
  const [captureCount, setCaptureCount] = useState(0)
  const timerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  const utc = utcParts(capturedAt)
  const dateLabel = formatDateShort(utc)
  const timeLabel = formatTime(utc)

  const reload = () => {
    setCapturedAt(new Date())
    setCaptureCount((count) => count + 1)
    setFlashing(true)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setFlashing(false), 460)
  }

  return (
    <>
      <div className="scan-row">
        <span className="scan-stamp" aria-label={`Captured ${dateLabel} UTC at ${timeLabel}`}>
          {dateLabel}
        </span>
        <button type="button" className="scan-reload" onClick={reload}>
          RELOAD
        </button>
        <span className="scan-time">{timeLabel}</span>
      </div>
      <figure className="scan-frame">
        <img
          src={scanFrame}
          width={529}
          height={416}
          alt="Grayscale still from the lab webcam showing desks, shelves and ceiling lights."
          draggable={false}
        />
        <span
          key={captureCount}
          className={`scan-flash${flashing ? ' is-active' : ''}`}
          aria-hidden="true"
        />
        <figcaption className="sr-only">Latest scan frame, captured in UTC.</figcaption>
      </figure>
    </>
  )
}
