import { Brand } from './Brand'
import { LogFeed } from './LogFeed'
import { ScanPanel } from './ScanPanel'
import { SchedulePanel } from './SchedulePanel'
import { SectionHeading } from './SectionHeading'

export function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Lab status">
      <Brand />

      <div className="sidebar-block sidebar-block--log">
        <SectionHeading label="Log" />
        <LogFeed />
      </div>

      <div className="sidebar-block sidebar-block--scan">
        <SectionHeading label="Scan" />
        <ScanPanel />
      </div>

      <div className="sidebar-block sidebar-block--schedule">
        <SectionHeading label="Schedule" />
        <SchedulePanel />
      </div>
    </aside>
  )
}
