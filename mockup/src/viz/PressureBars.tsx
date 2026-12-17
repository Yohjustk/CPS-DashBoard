import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useNow } from '../hooks/useNow'
import {
  PRESSURE_AXIS_MAX,
  PRESSURE_AXIS_MIN,
  PRESSURE_DAY_COUNT,
  PRESSURE_SLOTS_PER_DAY,
  buildPressureGrid,
} from '../model/pressureSeries'
import { jstParts } from '../model/time'
import { DASHBOARD_DATE_LABEL_OFFSETS } from '../model/dateWindow'
import { segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const DAY_MS = 86400000
const X_RIGHT = 3.6
const X_BAR_LEFT = -2
const AXIS_X = X_BAR_LEFT
const SLOT_WIDTH = (X_RIGHT - X_BAR_LEFT) / PRESSURE_SLOTS_PER_DAY
const CELL_DEPTH = 0.42
const Z_FRONT = (PRESSURE_DAY_COUNT * CELL_DEPTH) / 2
const Z_BACK = -Z_FRONT
const BAR_SIZE = SLOT_WIDTH * 0.84
const Y_FLOOR = 0
const Y_AXIS_TOP = 2.1
const TICK_COUNT = 5
const TIME_TICK_HOURS = [0, 4, 8, 12, 16, 20, 24]
const GRID_SHADE = 0.1
const AXIS_SHADE = 0.26
const TICK_SHADE = 0.34
const LABEL_HEIGHT = 0.22
const LABEL_OPACITY = 0.78
const WIRE_OPACITY = 0.42
const PRESSURE_LABEL_X = AXIS_X - 0.15
const DATE_LABEL_X = AXIS_X - 0.5

const CAMERA = {
  position: [0.5, 7.16, 9.21] as [number, number, number],
  fov: 30,
  target: [0.5, 0.9, 0.9] as [number, number, number],
}

const CAMERA_POSITION = new THREE.Vector3(...CAMERA.position)
const CAMERA_TARGET = new THREE.Vector3(...CAMERA.target)
const CAMERA_FORWARD = CAMERA_TARGET.clone().sub(CAMERA_POSITION).normalize()
const CAMERA_RIGHT = new THREE.Vector3()
  .crossVectors(CAMERA_FORWARD, new THREE.Vector3(0, 1, 0))
  .normalize()
const CAMERA_REFERENCE_DEPTH = CAMERA_TARGET.distanceTo(CAMERA_POSITION)
const CAMERA_TAN_HALF_FOV = Math.tan((CAMERA.fov * Math.PI) / 360)
const AVG_MARKER_PIXEL_HEIGHT = 12
const TAG_PIXEL_HEIGHT = 17

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function yForPressure(value: number): number {
  const ratio = clamp01(
    (value - PRESSURE_AXIS_MIN) / (PRESSURE_AXIS_MAX - PRESSURE_AXIS_MIN),
  )
  return Y_FLOOR + ratio * (Y_AXIS_TOP - Y_FLOOR)
}

function yForTick(index: number): number {
  return Y_FLOOR + ((Y_AXIS_TOP - Y_FLOOR) * index) / (TICK_COUNT - 1)
}

function pressureForTick(index: number): number {
  return (
    PRESSURE_AXIS_MIN +
    ((PRESSURE_AXIS_MAX - PRESSURE_AXIS_MIN) * index) / (TICK_COUNT - 1)
  )
}

function xForSlotBoundary(slotIndex: number): number {
  return X_BAR_LEFT + slotIndex * SLOT_WIDTH
}

function xForSlotCenter(slotIndex: number): number {
  return X_BAR_LEFT + (slotIndex + 0.5) * SLOT_WIDTH
}

function zForDayBoundary(dayIndex: number): number {
  return Z_FRONT - dayIndex * CELL_DEPTH
}

function zForDayCenter(dayOffset: number): number {
  return Z_FRONT - (dayOffset + 0.5) * CELL_DEPTH
}

type LabelAsset = {
  texture: THREE.CanvasTexture
  aspect: number
}

const labelCache = new Map<string, LabelAsset>()

function getLabelAsset(text: string): LabelAsset {
  const cached = labelCache.get(text)
  if (cached) return cached

  const fontSize = 40
  const paddingX = 6
  const paddingY = 5
  const font = `600 ${fontSize}px "Bahnschrift", "Noto Sans JP", sans-serif`
  const measureContext = document.createElement('canvas').getContext('2d')
  let measuredWidth = 0
  if (measureContext) {
    measureContext.font = font
    measuredWidth = Math.ceil(measureContext.measureText(text).width)
  }
  const canvas = document.createElement('canvas')
  canvas.width = measuredWidth + paddingX * 2
  canvas.height = fontSize + paddingY * 2
  const context = canvas.getContext('2d')
  if (context) {
    context.font = font
    context.fillStyle = '#ffffff'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, canvas.width / 2, canvas.height / 2 + 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const asset = { texture, aspect: canvas.width / canvas.height }
  labelCache.set(text, asset)
  return asset
}

type TipTagTexture = {
  texture: THREE.CanvasTexture
  aspect: number
}

const tipTagCache = new Map<string, TipTagTexture>()

function getTipTagTexture(text: string, flipped: boolean): TipTagTexture {
  const key = `${flipped ? 'right' : 'left'}|${text}`
  const cached = tipTagCache.get(key)
  if (cached) return cached

  const fontSize = 46
  const paddingY = 6
  const paddingX = 12
  const pointDepth = 24
  const font = `400 ${fontSize}px "Bahnschrift", "Noto Sans JP", sans-serif`
  const measureContext = document.createElement('canvas').getContext('2d')
  let measuredWidth = 0
  if (measureContext) {
    measureContext.font = font
    measuredWidth = Math.ceil(measureContext.measureText(text).width)
  }
  const canvasWidth = pointDepth + measuredWidth + paddingX * 2
  const canvasHeight = fontSize + paddingY * 2
  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight
  const context = canvas.getContext('2d')
  if (context) {
    const midY = canvasHeight / 2
    context.beginPath()
    if (flipped) {
      context.moveTo(canvasWidth, midY)
      context.lineTo(canvasWidth - pointDepth, 0)
      context.lineTo(0, 0)
      context.lineTo(0, canvasHeight)
      context.lineTo(canvasWidth - pointDepth, canvasHeight)
    } else {
      context.moveTo(0, midY)
      context.lineTo(pointDepth, 0)
      context.lineTo(canvasWidth, 0)
      context.lineTo(canvasWidth, canvasHeight)
      context.lineTo(pointDepth, canvasHeight)
    }
    context.closePath()
    context.fillStyle = '#ffffff'
    context.fill()
    context.font = font
    context.fillStyle = '#000000'
    context.textAlign = 'left'
    context.textBaseline = 'middle'
    context.fillText(text, flipped ? paddingX : pointDepth + paddingX, midY + 1)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const asset = { texture, aspect: canvasWidth / canvasHeight }
  tipTagCache.set(key, asset)
  return asset
}

let averageTriangleAsset: LabelAsset | null = null

function getAverageTriangleTexture(): LabelAsset {
  if (averageTriangleAsset) return averageTriangleAsset
  const width = 64
  const height = 104
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) {
    context.beginPath()
    context.moveTo(0, 0)
    context.lineTo(width, height / 2)
    context.lineTo(0, height)
    context.closePath()
    context.fillStyle = '#ffffff'
    context.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  averageTriangleAsset = { texture, aspect: width / height }
  return averageTriangleAsset
}

function labelWorldHeight(
  position: [number, number, number],
  baseHeight: number,
): number {
  const depth = new THREE.Vector3(...position)
    .sub(CAMERA_POSITION)
    .dot(CAMERA_FORWARD)
  return baseHeight * (depth / CAMERA_REFERENCE_DEPTH)
}

type AxisLabelDefinition = {
  key: string
  text: string
  position: [number, number, number]
  align: 'center' | 'right'
}

function AxisLabel({ text, position, align }: Omit<AxisLabelDefinition, 'key'>) {
  const { texture, aspect } = getLabelAsset(text)
  const height = labelWorldHeight(position, LABEL_HEIGHT)
  const width = height * aspect
  const x = align === 'right' ? position[0] - width / 2 : position[0]

  return (
    <sprite
      position={[x, position[1], position[2]]}
      scale={[width, height, 1]}
      renderOrder={7}
    >
      <spriteMaterial
        map={texture}
        color="#ffffff"
        transparent
        opacity={LABEL_OPACITY}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </sprite>
  )
}

type PressureMarkersProps = {
  averageY: number
  averageLineGeometry: THREE.BufferGeometry
  latestAnchor: [number, number, number]
  latestValue: number
}

function PressureMarkers({
  averageY,
  averageLineGeometry,
  latestAnchor,
  latestValue,
}: PressureMarkersProps) {
  const size = useThree((state) => state.size)
  const triangle = useMemo(() => getAverageTriangleTexture(), [])
  const avgLabelAsset = useMemo(() => getLabelAsset('AVG'), [])

  const markerDepth = new THREE.Vector3(AXIS_X, averageY, Z_FRONT)
    .sub(CAMERA_POSITION)
    .dot(CAMERA_FORWARD)
  const markerHeight =
    (AVG_MARKER_PIXEL_HEIGHT * 2 * markerDepth * CAMERA_TAN_HALF_FOV) /
    Math.max(1, size.height)
  const markerWidth = markerHeight * triangle.aspect
  const avgLabelBaseHeight = LABEL_HEIGHT * 1.1
  const avgLabelHeight = labelWorldHeight(
    [AXIS_X, averageY, Z_FRONT],
    avgLabelBaseHeight,
  )
  const avgLabelWidth = avgLabelHeight * avgLabelAsset.aspect
  const avgLabelPosition: [number, number, number] = [
    AXIS_X - 0.72 - avgLabelWidth / 2,
    averageY,
    Z_FRONT,
  ]

  const scratch = new THREE.Vector3(...latestAnchor).sub(CAMERA_POSITION)
  const tagDepth = scratch.dot(CAMERA_FORWARD)
  const canvasAspect = size.width / Math.max(1, size.height)
  const ndcX =
    scratch.dot(CAMERA_RIGHT) /
    (tagDepth * CAMERA_TAN_HALF_FOV * canvasAspect)
  const pixelX = (ndcX * 0.5 + 0.5) * size.width
  const text = `${latestValue.toFixed(1)} hPa`
  const probe = getTipTagTexture(text, false)
  const tagHeight =
    (TAG_PIXEL_HEIGHT * 2 * tagDepth * CAMERA_TAN_HALF_FOV) /
    Math.max(1, size.height)
  const tagWidthPx = TAG_PIXEL_HEIGHT * probe.aspect
  const rightSpace = size.width - pixelX
  const leftSpace = pixelX
  let flipped = rightSpace < tagWidthPx + 4
  if (flipped && leftSpace < tagWidthPx + 4) {
    flipped = leftSpace < rightSpace
  }
  const tagAsset = getTipTagTexture(text, flipped)
  const tagWidth = tagHeight * tagAsset.aspect
  const tagPosition: [number, number, number] = [
    latestAnchor[0] + (flipped ? -tagWidth / 2 : tagWidth / 2),
    latestAnchor[1],
    latestAnchor[2],
  ]

  return (
    <>
      <lineSegments
        geometry={averageLineGeometry}
        position={[0, averageY, 0]}
        renderOrder={6}
      >
        <lineBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.55}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </lineSegments>

      <sprite
        position={[AXIS_X + markerWidth / 2, averageY, Z_FRONT]}
        scale={[markerWidth, markerHeight, 1]}
        renderOrder={7}
      >
        <spriteMaterial
          map={triangle.texture}
          color="#ffffff"
          transparent
          opacity={1}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      <sprite
        position={avgLabelPosition}
        scale={[avgLabelWidth, avgLabelHeight, 1]}
        renderOrder={7}
      >
        <spriteMaterial
          map={avgLabelAsset.texture}
          color="#ffffff"
          transparent
          opacity={LABEL_OPACITY}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      <sprite
        position={tagPosition}
        scale={[tagWidth, tagHeight, 1]}
        renderOrder={8}
      >
        <spriteMaterial
          map={tagAsset.texture}
          color="#ffffff"
          transparent
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>
    </>
  )
}

export function PressureBars() {
  const now = useNow(1000)
  const cells = useMemo(
    () =>
      buildPressureGrid(now).filter(
        (cell): cell is typeof cell & { value: number } => cell.value !== null,
      ),
    [now],
  )

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  const boxEdges = useMemo(
    () => new THREE.EdgesGeometry(boxGeometry),
    [boxGeometry],
  )
  useEffect(
    () => () => {
      boxEdges.dispose()
      boxGeometry.dispose()
    },
    [boxGeometry, boxEdges],
  )

  const gridGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const colors: number[] = []
    const add = (
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
      shade: number,
    ) => {
      positions.push(x1, y1, z1, x2, y2, z2)
      colors.push(shade, shade, shade, shade, shade, shade)
    }

    for (
      let slotIndex = 0;
      slotIndex <= PRESSURE_SLOTS_PER_DAY;
      slotIndex += 1
    ) {
      const x = xForSlotBoundary(slotIndex)
      add(x, Y_FLOOR, Z_FRONT, x, Y_FLOOR, Z_BACK, GRID_SHADE)
    }
    for (let dayIndex = 0; dayIndex <= PRESSURE_DAY_COUNT; dayIndex += 1) {
      const z = zForDayBoundary(dayIndex)
      add(X_BAR_LEFT, Y_FLOOR, z, X_RIGHT, Y_FLOOR, z, GRID_SHADE)
    }
    add(AXIS_X, Y_FLOOR, Z_FRONT, X_RIGHT, Y_FLOOR, Z_FRONT, AXIS_SHADE)
    add(X_BAR_LEFT, Y_FLOOR, Z_FRONT, X_BAR_LEFT, Y_FLOOR, Z_BACK, AXIS_SHADE)
    add(AXIS_X, Y_FLOOR, Z_FRONT, AXIS_X, Y_AXIS_TOP, Z_FRONT, AXIS_SHADE)

    const tickLength = 0.17
    for (let i = 0; i < TICK_COUNT; i += 1) {
      const y = yForTick(i)
      add(AXIS_X, y, Z_FRONT, AXIS_X + tickLength, y, Z_FRONT, TICK_SHADE)
    }

    return segmentsToGeometry(positions, colors)
  }, [])

  const averageLineGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const dash = 0.07
    const gap = 0.08
    let x = AXIS_X
    while (x < X_RIGHT) {
      const end = Math.min(X_RIGHT, x + dash)
      positions.push(x, 0, Z_FRONT, end, 0, Z_FRONT)
      x += dash + gap
    }
    return segmentsToGeometry(positions)
  }, [])

  const latestCell = cells.find((cell) => cell.isLatest) ?? cells[cells.length - 1]
  const averageValue =
    cells.length > 0
      ? cells.reduce((total, cell) => total + cell.value, 0) / cells.length
      : 1013
  const averageY = yForPressure(averageValue)
  const latestAnchor: [number, number, number] = latestCell
    ? [
        xForSlotCenter(latestCell.slotIndex),
        yForPressure(latestCell.value),
        zForDayCenter(latestCell.dayOffset),
      ]
    : [0, 0, 0]

  const parts = jstParts(now)
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`
  const labels = useMemo<AxisLabelDefinition[]>(() => {
    const definitions: AxisLabelDefinition[] = []
    for (const hour of TIME_TICK_HOURS) {
      definitions.push({
        key: `time-${hour}`,
        text: `${hour}h`,
        position: [xForSlotBoundary(hour), Y_FLOOR, Z_FRONT + 0.42],
        align: 'center',
      })
    }
    for (let i = 0; i < TICK_COUNT; i += 1) {
      definitions.push({
        key: `pressure-${i}`,
        text: String(Math.round(pressureForTick(i))),
        position: [PRESSURE_LABEL_X, yForTick(i), Z_FRONT],
        align: 'right',
      })
    }
    definitions.push({
      key: 'pressure-unit',
      text: 'hPa',
      position: [PRESSURE_LABEL_X, Y_AXIS_TOP + 0.34, Z_FRONT],
      align: 'right',
    })
    const [year, month, day] = dateKey.split('-').map(Number)
    const todayMs = Date.UTC(year, month - 1, day)
    for (const dayOffset of DASHBOARD_DATE_LABEL_OFFSETS) {
      const date = new Date(todayMs - dayOffset * DAY_MS)
      const text = `${String(date.getUTCMonth() + 1).padStart(2, '0')}/${String(
        date.getUTCDate(),
      ).padStart(2, '0')}`
      definitions.push({
        key: `date-${dayOffset}`,
        text,
        position: [DATE_LABEL_X, Y_FLOOR, zForDayCenter(dayOffset)],
        align: 'right',
      })
    }
    return definitions
  }, [dateKey])

  return (
    <SceneShell
      label="Perspective grid of square-base pressure cuboids across four dates and six daily time slots, drawn as hidden-line wireframes with the latest cuboid filled white."
      camera={CAMERA}
      autoRotateSpeed={0}
    >
      <lineSegments geometry={gridGeometry} renderOrder={0}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.62}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>

      {cells.map((cell) => {
        const height = yForPressure(cell.value)
        const x = xForSlotCenter(cell.slotIndex)
        const z = zForDayCenter(cell.dayOffset)
        return (
          <group key={cell.key} position={[x, 0, z]}>
            <mesh
              geometry={boxGeometry}
              position={[0, height / 2, 0]}
              scale={[BAR_SIZE, height, BAR_SIZE]}
              renderOrder={cell.isLatest ? 4 : 2}
            >
              <meshBasicMaterial
                color={cell.isLatest ? '#ffffff' : '#000000'}
                polygonOffset
                polygonOffsetFactor={1}
                polygonOffsetUnits={1}
                toneMapped={false}
              />
            </mesh>
            <lineSegments
              geometry={boxEdges}
              position={[0, height / 2, 0]}
              scale={[BAR_SIZE, height, BAR_SIZE]}
              frustumCulled={false}
              renderOrder={cell.isLatest ? 5 : 3}
            >
              <lineBasicMaterial
                color={cell.isLatest ? '#000000' : '#ffffff'}
                transparent
                opacity={cell.isLatest ? 0.55 : WIRE_OPACITY}
                depthWrite={false}
                toneMapped={false}
              />
            </lineSegments>
          </group>
        )
      })}

      {labels.map((label) => (
        <AxisLabel
          key={label.key}
          text={label.text}
          position={label.position}
          align={label.align}
        />
      ))}

      <PressureMarkers
        averageY={averageY}
        averageLineGeometry={averageLineGeometry}
        latestAnchor={latestAnchor}
        latestValue={latestCell?.value ?? averageValue}
      />
    </SceneShell>
  )
}
