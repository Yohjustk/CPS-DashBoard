import { DashboardGrid } from './components/DashboardGrid'
import { Sidebar } from './components/Sidebar'

export default function App() {
  return (
    <div className="app">
      <h1 className="sr-only">
        CPS LAB Data Board — 3D temperature visualization exploration
      </h1>
      <Sidebar />
      <DashboardGrid />
    </div>
  )
}
