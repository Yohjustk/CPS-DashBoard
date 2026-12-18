import { useMemo } from 'react'
import { getTemperatureModel } from '../model/temperature'
import {
  PLACEHOLDER_CHARTS_VISIBLE,
  type VizDefinition,
} from '../viz/registry'

export function Panel({ viz }: { viz: VizDefinition }) {
  const titleId = `panel-title-${viz.id}`
  const Graph = viz.graph
  const HeaderReading = viz.headerReading

  return (
    <section className={`panel panel--${viz.id}`} aria-labelledby={titleId}>
      <span className="panel-reg panel-reg--tr" aria-hidden="true" />
      <span className="panel-reg panel-reg--bl" aria-hidden="true" />
      <span className="panel-reg panel-reg--br" aria-hidden="true" />
      <span className="panel-edge" aria-hidden="true" />
      <span className="panel-bar" aria-hidden="true" />

      <header className="panel-head">
        <h2 className="panel-title" id={titleId}>
          <span className="panel-title__ja" lang="ja">
            {viz.titleJa}
          </span>
          <span className="panel-title__pipe" aria-hidden="true" />
          <span className="panel-title__en">{viz.titleEn}</span>
        </h2>
        {HeaderReading ? (
          <HeaderReading />
        ) : PLACEHOLDER_CHARTS_VISIBLE ? (
          <span className="panel-kind">
            <span className="panel-kind__index">{viz.index}</span>
            <span className="panel-kind__slash">/</span>
            <span>{viz.name}</span>
          </span>
        ) : null}
      </header>

      {Graph ? (
        <div className="panel-viz panel-viz--graph">
          <Graph />
        </div>
      ) : PLACEHOLDER_CHARTS_VISIBLE ? (
        <PanelChart viz={viz} />
      ) : null}
    </section>
  )
}

function PanelChart({ viz }: { viz: VizDefinition }) {
  const model = useMemo(
    () => getTemperatureModel(viz.seed, viz.periodic ?? false),
    [viz],
  )
  const reading = viz.readMetric(model)
  const Visualization = viz.component

  return (
    <>
      <div className="panel-viz">
        <Visualization model={model} />
      </div>
      <footer className="panel-foot">
        <span className="panel-metric">
          <span className="panel-tick" aria-hidden="true" />
          <span className="panel-metric__label">now</span>
          <strong>{reading.now}</strong>
          {reading.delta ? (
            <span className={`panel-delta panel-delta--${reading.deltaTrend ?? 'up'}`}>
              {reading.delta}
            </span>
          ) : null}
        </span>
        <span className="panel-metric panel-metric--right">
          <span className="panel-metric__label">{reading.detailLabel}</span>
          <strong>{reading.detail}</strong>
          <span className="panel-tick" aria-hidden="true" />
        </span>
      </footer>
    </>
  )
}
