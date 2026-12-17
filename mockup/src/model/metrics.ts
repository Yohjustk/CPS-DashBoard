import {
  formatC,
  formatDelta,
  formatRange,
  type TemperatureModel,
} from './temperature'

export type MetricReading = {
  now: string
  delta?: string
  deltaTrend?: 'up' | 'down'
  detailLabel: string
  detail: string
}

type NumericReadingOptions = {
  unit: string
  domain: [number, number]
  decimals: number
  deltaScale: number
  deltaDecimals?: number
}

export type MetricReader = (model: TemperatureModel) => MetricReading

export function temperatureReading(model: TemperatureModel): MetricReading {
  return {
    now: formatC(model.nowC),
    delta: formatDelta(model.deltaC),
    deltaTrend: model.deltaC >= 0 ? 'up' : 'down',
    detailLabel: 'range',
    detail: formatRange(model),
  }
}

export function createNumericReading(options: NumericReadingOptions): MetricReader {
  const { unit, domain, decimals, deltaScale } = options
  const deltaDecimals = options.deltaDecimals ?? decimals
  const [low, high] = domain

  return (model) => {
    const value = low + model.normalized(0.58, 0.43) * (high - low)
    const deltaValue = Number((model.deltaC * deltaScale).toFixed(deltaDecimals))
    const sign = deltaValue >= 0 ? '+' : '−'
    return {
      now: `${value.toFixed(decimals)}${unit}`,
      delta: `${sign}${Math.abs(deltaValue).toFixed(deltaDecimals)}`,
      deltaTrend: deltaValue >= 0 ? 'up' : 'down',
      detailLabel: 'range',
      detail: `${low.toFixed(decimals)}–${high.toFixed(decimals)}${unit}`,
    }
  }
}

export function lightingReading(model: TemperatureModel): MetricReading {
  const zonesOn = 3 + Math.round(model.normalized(0.35, 0.55) * 3)
  return {
    now: zonesOn > 0 ? 'ON' : 'OFF',
    detailLabel: 'zones',
    detail: `${zonesOn} / 6`,
  }
}

export function staffPresenceReading(model: TemperatureModel): MetricReading {
  const staffIn = 1 + Math.round(model.normalized(0.42, 0.58) * 2)
  return {
    now: staffIn > 0 ? 'Present' : 'Away',
    detailLabel: 'staff',
    detail: `${staffIn} / 3`,
  }
}
