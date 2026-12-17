import { VISUALIZATIONS } from '../viz/registry'
import { Panel } from './Panel'

export function DashboardGrid() {
  return (
    <main className="dashboard" aria-label="Temperature visualization exploration">
      {VISUALIZATIONS.map((viz) => (
        <Panel key={viz.id} viz={viz} />
      ))}
    </main>
  )
}
