import logoUrl from '../assets/logo.svg'

export function Brand() {
  return (
    <div className="brand" aria-hidden="true">
      <img
        className="brand__logo"
        src={logoUrl}
        alt=""
        width={169}
        height={44}
        draggable={false}
      />
      <div className="brand__board">
        <span>Data</span>
        <span>Board</span>
      </div>
      <span className="brand__ticks" />
    </div>
  )
}
