import type { ComponentType } from 'react'
import { Co2HeaderReading } from '../components/Co2HeaderReading'
import { HumidityHeaderReading } from '../components/HumidityHeaderReading'
import { LightingHeaderReading } from '../components/LightingHeaderReading'
import { MeetingHeaderReading } from '../components/MeetingHeaderReading'
import { Pm25HeaderReading } from '../components/Pm25HeaderReading'
import { OccupancyHeaderReading } from '../components/OccupancyHeaderReading'
import { PressureHeaderReading } from '../components/PressureHeaderReading'
import { TemperatureHeaderReading } from '../components/TemperatureHeaderReading'
import { TrashHeaderReading } from '../components/TrashHeaderReading'
import {
  createNumericReading,
  lightingReading,
  meetingReading,
  temperatureReading,
  type MetricReader,
} from '../model/metrics'
import type { TemperatureModel } from '../model/temperature'
import { Co2Rings } from './Co2Rings'
import { ColumnField } from './ColumnField'
import { ConvectionRibbons } from './ConvectionRibbons'
import { HumidityHeatmap } from './HumidityHeatmap'
import { IsothermStrata } from './IsothermStrata'
import { LightingRings } from './LightingRings'
import { MeetingPlexus } from './MeetingPlexus'
import { OccupancySilhouettes } from './OccupancySilhouettes'
import { PolarCrown } from './PolarCrown'
import { Pm25IcoSphere } from './Pm25IcoSphere'
import { PressureBars } from './PressureBars'
import { RidgelineField } from './RidgelineField'
import { SurfaceField } from './SurfaceField'
import { TemperatureLines } from './TemperatureLines'
import { ThermalPointCloud } from './ThermalPointCloud'
import { ThermalSphere } from './ThermalSphere'
import { TrashBins } from './TrashBins'
import { VoxelVolume } from './VoxelVolume'

export const PLACEHOLDER_CHARTS_VISIBLE = false

export type VizProps = {
  model: TemperatureModel
}

export type VizDefinition = {
  id: string
  index: string
  name: string
  titleJa: string
  titleEn: string
  seed: number
  periodic?: boolean
  component: ComponentType<VizProps>
  graph?: ComponentType
  headerReading?: ComponentType
  readMetric: MetricReader
}

export const VISUALIZATIONS: VizDefinition[] = [
  {
    id: 'surface',
    index: '01',
    name: 'Surface field',
    titleJa: '気温',
    titleEn: 'Temperature',
    seed: 101,
    component: SurfaceField,
    graph: TemperatureLines,
    headerReading: TemperatureHeaderReading,
    readMetric: temperatureReading,
  },
  {
    id: 'columns',
    index: '02',
    name: 'Column array',
    titleJa: '湿度',
    titleEn: 'Humidity',
    seed: 214,
    component: ColumnField,
    graph: HumidityHeatmap,
    headerReading: HumidityHeaderReading,
    readMetric: createNumericReading({
      unit: '%',
      domain: [35, 70],
      decimals: 1,
      deltaScale: 1.8,
    }),
  },
  {
    id: 'sphere',
    index: '03',
    name: 'Thermal sphere',
    titleJa: 'CO2',
    titleEn: 'Concentration',
    seed: 331,
    periodic: true,
    component: ThermalSphere,
    graph: Co2Rings,
    headerReading: Co2HeaderReading,
    readMetric: createNumericReading({
      unit: ' ppm',
      domain: [420, 1200],
      decimals: 0,
      deltaScale: 40,
    }),
  },
  {
    id: 'strata',
    index: '04',
    name: 'Isotherm strata',
    titleJa: 'PM2.5',
    titleEn: 'Particulates',
    seed: 442,
    component: IsothermStrata,
    graph: Pm25IcoSphere,
    headerReading: Pm25HeaderReading,
    readMetric: createNumericReading({
      unit: ' µg/m3',
      domain: [2, 35],
      decimals: 1,
      deltaScale: 1.2,
    }),
  },
  {
    id: 'ridge',
    index: '05',
    name: 'Ridgeline stack',
    titleJa: '気圧',
    titleEn: 'Pressure',
    seed: 557,
    component: RidgelineField,
    graph: PressureBars,
    headerReading: PressureHeaderReading,
    readMetric: createNumericReading({
      unit: ' hPa',
      domain: [995, 1025],
      decimals: 1,
      deltaScale: 0.7,
    }),
  },
  {
    id: 'voxels',
    index: '06',
    name: 'Voxel volume',
    titleJa: '在室人数',
    titleEn: 'Occupancy',
    seed: 668,
    component: VoxelVolume,
    graph: OccupancySilhouettes,
    headerReading: OccupancyHeaderReading,
    readMetric: createNumericReading({
      unit: '人',
      domain: [0, 15],
      decimals: 0,
      deltaScale: 1,
    }),
  },
  {
    id: 'crown',
    index: '07',
    name: 'Polar crown',
    titleJa: 'ゴミ箱状況',
    titleEn: 'Trash status',
    seed: 773,
    periodic: true,
    component: PolarCrown,
    graph: TrashBins,
    headerReading: TrashHeaderReading,
    readMetric: createNumericReading({
      unit: '%',
      domain: [0, 100],
      decimals: 0,
      deltaScale: 3,
    }),
  },
  {
    id: 'particles',
    index: '08',
    name: 'Particle field',
    titleJa: '電気点灯有無',
    titleEn: 'Lighting',
    seed: 886,
    component: ThermalPointCloud,
    graph: LightingRings,
    headerReading: LightingHeaderReading,
    readMetric: lightingReading,
  },
  {
    id: 'meeting',
    index: '09',
    name: 'Meeting plexus',
    titleJa: 'CPSLabミーティング開催状況',
    titleEn: 'Meeting',
    seed: 995,
    component: ConvectionRibbons,
    graph: MeetingPlexus,
    headerReading: MeetingHeaderReading,
    readMetric: meetingReading,
  },
]
