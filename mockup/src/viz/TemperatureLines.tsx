import { useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useReducedMotion } from '../hooks/useReducedMotion'
import {
  TEMPERATURE_DAYS_BACK,
  TEMPERATURE_SAMPLES_PER_DAY,
  averageSeriesUpToFraction,
  getTemperatureSeries,
  sampleSeriesAtFraction,
} from '../model/temperatureSeries'
import { jstDayFraction } from '../model/time'
import {
  DASHBOARD_DATE_LABEL_OFFSETS,
  DASHBOARD_DATE_LABEL_STEP_DAYS,
} from '../model/dateWindow'
import { segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const DAYS_BACK = TEMPERATURE_DAYS_BACK
const SAMPLES = TEMPERATURE_SAMPLES_PER_DAY
const X_HALF = 3.15
const Z_FRONT = 2.4
const Z_BACK = -4.0
const Z_STEP = (Z_FRONT - Z_BACK) / DAYS_BACK
const Y_FLOOR = 0
const Y_AXIS_TOP = 4.2
const TEMP_AXIS_MIN = 18
const TEMP_AXIS_MAX = 34
const REVEAL_MS = 2200
const TIME_TICKS = [0, 6, 12, 18, 24]
const DAY_TICK_STEP = DASHBOARD_DATE_LABEL_STEP_DAYS
const TEMP_TICK_COUNT = 5
const GRID_SHADE = 0.1
const AXIS_SHADE = 0.26
const TICK_SHADE = 0.34
const LABEL_HEIGHT = 0.28
const LABEL_OPACITY = 0.78
const TAG_PIXEL_HEIGHT = 17
const AVG_MARKER_PIXEL_HEIGHT = 12
const TODAY_THICKNESS_OFFSETS = [-0.02, -0.01, 0, 0.01, 0.02]

const CAMERA = {
  position: [-0.6, 6.0, 9.5] as [number, number, number],
  fov: 30,
  target: [-0.6, 1.0, -0.25] as [number, number, number],
}

const CAMERA_POSITION = new THREE.Vector3(...CAMERA.position)
const CAMERA_TARGET = new THREE.Vector3(...CAMERA.target)
const CAMERA_FORWARD = CAMERA_TARGET.clone().sub(CAMERA_POSITION).normalize()
const CAMERA_RIGHT = new THREE.Vector3()
  .crossVectors(CAMERA_FORWARD, new THREE.Vector3(0, 1, 0))
  .normalize()
const CAMERA_REFERENCE_DEPTH = CAMERA_TARGET.distanceTo(CAMERA_POSITION)
const CAMERA_TAN_HALF_FOV = Math.tan((CAMERA.fov * Math.PI) / 360)

function yForTemperature(temperature: number): number {
  const ratio =
    (temperature - TEMP_AXIS_MIN) / (TEMP_AXIS_MAX - TEMP_AXIS_MIN)
  return Y_FLOOR + ratio * (Y_AXIS_TOP - Y_FLOOR)
}

function yForTick(index: number): number {
  return Y_FLOOR + ((Y_AXIS_TOP - Y_FLOOR) * index) / (TEMP_TICK_COUNT - 1)
}

function temperatureForTick(index: number): number {
  return (
    TEMP_AXIS_MIN +
    ((TEMP_AXIS_MAX - TEMP_AXIS_MIN) * index) / (TEMP_TICK_COUNT - 1)
  )
}

function xFor(sampleIndex: number): number {
  return -X_HALF + (sampleIndex / (SAMPLES - 1)) * 2 * X_HALF
}

function zFor(dayOffset: number): number {
  return Z_FRONT - dayOffset * Z_STEP
}

type LabelTexture = {
  texture: THREE.CanvasTexture
  aspect: number
}

const labelTextureCache = new Map<string, LabelTexture>()

function getLabelTexture(text: string): LabelTexture {
  const cached = labelTextureCache.get(text)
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
  const canvasWidth = measuredWidth + paddingX * 2
  const canvasHeight = fontSize + paddingY * 2

  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight
  const context = canvas.getContext('2d')
  if (context) {
    context.font = font
    context.fillStyle = '#ffffff'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, canvasWidth / 2, canvasHeight / 2 + 1)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const result = { texture, aspect: canvasWidth / canvasHeight }
  labelTextureCache.set(text, result)
  return result
}

function labelWorldHeight(position: [number, number, number]): number {
  const depth = new THREE.Vector3(...position)
    .sub(CAMERA_POSITION)
    .dot(CAMERA_FORWARD)
  return LABEL_HEIGHT * (depth / CAMERA_REFERENCE_DEPTH)
}

type AxisLabelDefinition = {
  key: string
  text: string
  position: [number, number, number]
  align: 'center' | 'right'
}

function AxisLabel({ text, position, align }: Omit<AxisLabelDefinition, 'key'>) {
  const { texture, aspect } = getLabelTexture(text)
  const height = labelWorldHeight(position)
  const width = height * aspect
  const x = align === 'right' ? position[0] - width / 2 : position[0]

  return (
    <sprite position={[x, position[1], position[2]]} scale={[width, height, 1]} renderOrder={7}>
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
    context.fillText(
      text,
      flipped ? paddingX : pointDepth + paddingX,
      midY + 1,
    )
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const result = { texture, aspect: canvasWidth / canvasHeight }
  tipTagCache.set(key, result)
  return result
}

let averageTriangleAsset: LabelTexture | null = null

function getAverageTriangleTexture(): LabelTexture {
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

type TodayAnimatorProps = {
  todayGeometry: THREE.BufferGeometry
  tipGeometry: THREE.BufferGeometry
  todayPoints: Float32Array
  todayValues: Float32Array
  tagRef: RefObject<THREE.Sprite | null>
  dottedRef: RefObject<THREE.LineSegments | null>
  avgMarkerRef: RefObject<THREE.Sprite | null>
  avgLabelRef: RefObject<THREE.Sprite | null>
  reducedMotion: boolean
}

function TodayAnimator({
  todayGeometry,
  tipGeometry,
  todayPoints,
  todayValues,
  tagRef,
  dottedRef,
  avgMarkerRef,
  avgLabelRef,
  reducedMotion,
}: TodayAnimatorProps) {
  const startRef = useRef<number | null>(null)
  const tagKeyRef = useRef('')
  const size = useThree((state) => state.size)
  const scratch = useMemo(() => new THREE.Vector3(), [])
  const triangleAsset = useMemo(() => getAverageTriangleTexture(), [])
  const avgLabelAsset = useMemo(() => getLabelTexture('AVG'), [])

  useFrame(() => {
    const nowMs = performance.now()
    if (startRef.current === null) startRef.current = nowMs
    const target = jstDayFraction(new Date())
    let fraction = target
    if (!reducedMotion) {
      const progress = Math.min(1, (nowMs - startRef.current) / REVEAL_MS)
      const eased = 1 - Math.pow(1 - progress, 3)
      fraction = target * eased
    }
    fraction = Math.min(1, Math.max(0, fraction))

    const segments = SAMPLES - 1
    const position = fraction * segments
    const whole = Math.min(segments, Math.floor(position))
    const local = position - whole

    todayGeometry.setDrawRange(0, Math.min(segments, whole) * 2)

    const baseIndex = Math.min(segments, whole) * 3
    const ax = todayPoints[baseIndex]
    const ay = todayPoints[baseIndex + 1]
    const az = todayPoints[baseIndex + 2]
    let ex = ax
    let ey = ay
    let ez = az

    if (whole < segments) {
      const nextIndex = (whole + 1) * 3
      const bx = todayPoints[nextIndex]
      const by = todayPoints[nextIndex + 1]
      const bz = todayPoints[nextIndex + 2]
      ex = ax + (bx - ax) * local
      ey = ay + (by - ay) * local
      ez = az + (bz - az) * local
      const tipAttribute = tipGeometry.getAttribute('position') as THREE.BufferAttribute
      tipAttribute.setXYZ(0, ax, ay, az)
      tipAttribute.setXYZ(1, ex, ey, ez)
      tipAttribute.needsUpdate = true
      tipGeometry.setDrawRange(0, 2)
    } else {
      tipGeometry.setDrawRange(0, 0)
      const endIndex = (SAMPLES - 1) * 3
      ex = todayPoints[endIndex]
      ey = todayPoints[endIndex + 1]
      ez = todayPoints[endIndex + 2]
    }

    const tipValue = sampleSeriesAtFraction(todayValues, fraction)
    const meanValue = averageSeriesUpToFraction(todayValues, fraction)
    const meanY = yForTemperature(meanValue)
    if (dottedRef.current) dottedRef.current.position.y = meanY

    const marker = avgMarkerRef.current
    if (marker) {
      scratch.set(-X_HALF, meanY, zFor(0)).sub(CAMERA_POSITION)
      const markerDepth = scratch.dot(CAMERA_FORWARD)
      const markerHeight =
        (AVG_MARKER_PIXEL_HEIGHT * 2 * markerDepth * CAMERA_TAN_HALF_FOV) /
        Math.max(1, size.height)
      const markerWidth = markerHeight * triangleAsset.aspect
      marker.scale.set(markerWidth, markerHeight, 1)
      marker.position.set(-X_HALF + markerWidth / 2, meanY, zFor(0))
    }

    const avgLabel = avgLabelRef.current
    if (avgLabel) {
      const labelHeight = labelWorldHeight([-X_HALF, meanY, zFor(0)]) * 1.25
      const labelWidth = labelHeight * avgLabelAsset.aspect
      avgLabel.scale.set(labelWidth, labelHeight, 1)
      avgLabel.position.set(
        -X_HALF - 0.12 - labelWidth / 2,
        meanY,
        zFor(0),
      )
    }

    const tag = tagRef.current
    if (tag) {
      scratch.set(ex, ey, ez).sub(CAMERA_POSITION)
      const depth = scratch.dot(CAMERA_FORWARD)
      const canvasAspect = size.width / Math.max(1, size.height)
      const ndcX =
        scratch.dot(CAMERA_RIGHT) /
        (depth * CAMERA_TAN_HALF_FOV * canvasAspect)
      const pixelX = (ndcX * 0.5 + 0.5) * size.width
      const text = `${tipValue.toFixed(1)} °C`
      const probe = getTipTagTexture(text, false)
      const tagHeight = (TAG_PIXEL_HEIGHT * 2 * depth * CAMERA_TAN_HALF_FOV) / Math.max(1, size.height)
      const tagWidthPx = TAG_PIXEL_HEIGHT * probe.aspect
      const rightSpace = size.width - pixelX
      const leftSpace = pixelX
      let flipped = rightSpace < tagWidthPx + 4
      if (flipped && leftSpace < tagWidthPx + 4) {
        flipped = leftSpace < rightSpace
      }
      const asset = getTipTagTexture(text, flipped)
      const width = tagHeight * asset.aspect
      tag.scale.set(width, tagHeight, 1)
      tag.position.set(
        ex + (flipped ? -width / 2 : width / 2),
        ey,
        ez,
      )
      const nextKey = `${flipped ? 'right' : 'left'}|${text}`
      if (tagKeyRef.current !== nextKey) {
        const material = tag.material as THREE.SpriteMaterial
        material.map = asset.texture
        material.needsUpdate = true
        tagKeyRef.current = nextKey
      }
    }
  })

  return null
}

export function TemperatureLines() {
  const reducedMotion = useReducedMotion()
  const tagRef = useRef<THREE.Sprite>(null)
  const dottedRef = useRef<THREE.LineSegments>(null)
  const avgMarkerRef = useRef<THREE.Sprite>(null)
  const avgLabelRef = useRef<THREE.Sprite>(null)

  const series = getTemperatureSeries()

  const todayValues = series.valuesByDay[0]

  const todayPoints = useMemo(() => {
    const points = new Float32Array(SAMPLES * 3)
    for (let i = 0; i < SAMPLES; i += 1) {
      points[i * 3] = xFor(i)
      points[i * 3 + 1] = yForTemperature(todayValues[i])
      points[i * 3 + 2] = zFor(0)
    }
    return points
  }, [todayValues])

  const initialMean = useMemo(() => {
    let sum = 0
    for (let i = 0; i < todayValues.length; i += 1) sum += todayValues[i]
    return sum / todayValues.length
  }, [todayValues])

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

    const xStart = -X_HALF
    const xEnd = X_HALF
    const zFront = zFor(0)
    const zBack = zFor(DAYS_BACK)
    const timeXs = TIME_TICKS.map((hour) => xStart + (hour / 24) * 2 * X_HALF)
    const dayZs: number[] = []
    for (let dayOffset = 0; dayOffset <= DAYS_BACK; dayOffset += DAY_TICK_STEP) {
      dayZs.push(zFor(dayOffset))
    }

    for (const x of timeXs) {
      add(x, Y_FLOOR, zFront, x, Y_FLOOR, zBack, GRID_SHADE)
    }
    for (const z of dayZs) {
      add(xStart, Y_FLOOR, z, xEnd, Y_FLOOR, z, GRID_SHADE)
    }

    add(xStart, Y_FLOOR, zFront, xEnd, Y_FLOOR, zFront, AXIS_SHADE)
    add(xStart, Y_FLOOR, zFront, xStart, Y_FLOOR, zBack, AXIS_SHADE)
    add(xStart, Y_FLOOR, zFront, xStart, Y_AXIS_TOP, zFront, AXIS_SHADE)

    const tickLength = 0.18
    for (let i = 0; i < TEMP_TICK_COUNT; i += 1) {
      const y = yForTick(i)
      add(xStart, y, zFront, xStart + tickLength, y, zFront, TICK_SHADE)
    }

    return segmentsToGeometry(positions, colors)
  }, [])

  const historicalGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const colors: number[] = []
    const stride = 2

    for (let dayOffset = DAYS_BACK; dayOffset >= 1; dayOffset -= 1) {
      const age = (dayOffset - 1) / (DAYS_BACK - 1)
      const visibility = Math.max(0, 1 - age)
      if (visibility <= 0) continue
      const shade = 0.86 * Math.pow(visibility, 1.15)
      const values = series.valuesByDay[dayOffset]
      const z = zFor(dayOffset)
      for (let i = 0; i + stride < SAMPLES; i += stride) {
        for (const sampleIndex of [i, i + stride]) {
          positions.push(
            xFor(sampleIndex),
            yForTemperature(values[sampleIndex]),
            z,
          )
          colors.push(shade, shade, shade)
        }
      }
    }

    return segmentsToGeometry(positions, colors)
  }, [series])

  const todayGeometry = useBufferGeometry(() => {
    const positions = new Float32Array((SAMPLES - 1) * 2 * 3)
    for (let i = 0; i < SAMPLES - 1; i += 1) {
      const a = i * 3
      const b = (i + 1) * 3
      positions.set(
        [
          todayPoints[a],
          todayPoints[a + 1],
          todayPoints[a + 2],
          todayPoints[b],
          todayPoints[b + 1],
          todayPoints[b + 2],
        ],
        i * 6,
      )
    }
    const geometry = segmentsToGeometry(positions)
    geometry.setDrawRange(0, 0)
    return geometry
  }, [todayPoints])

  const tipGeometry = useBufferGeometry(() => {
    const geometry = segmentsToGeometry(new Float32Array(6))
    geometry.setDrawRange(0, 0)
    return geometry
  }, [])

  const averageLineGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const z = zFor(0)
    const dash = 0.07
    const gap = 0.08
    let x = -X_HALF
    while (x < X_HALF) {
      const end = Math.min(X_HALF, x + dash)
      positions.push(x, 0, z, end, 0, z)
      x += dash + gap
    }
    return segmentsToGeometry(positions)
  }, [])

  const labels = useMemo<AxisLabelDefinition[]>(() => {
    const definitions: AxisLabelDefinition[] = []
    const xStart = -X_HALF
    const xEnd = X_HALF
    const zFront = zFor(0)

    for (const hour of TIME_TICKS) {
      const x = xStart + (hour / 24) * (xEnd - xStart)
      definitions.push({
        key: `time-${hour}`,
        text: `${hour}h`,
        position: [x, Y_FLOOR, zFront + 0.32],
        align: 'center',
      })
    }

    for (let i = 0; i < TEMP_TICK_COUNT; i += 1) {
      const value = temperatureForTick(i)
      const text = Number.isInteger(value) ? `${value}°C` : `${value.toFixed(1)}°C`
      definitions.push({
        key: `temp-${i}`,
        text,
        position: [xStart - 0.15, yForTick(i), zFront],
        align: 'right',
      })
    }

    const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000)
    const todayUtcMidnight = Date.UTC(
      jstNow.getUTCFullYear(),
      jstNow.getUTCMonth(),
      jstNow.getUTCDate(),
    )
    for (const dayOffset of DASHBOARD_DATE_LABEL_OFFSETS) {
      const date = new Date(todayUtcMidnight - dayOffset * 86400000)
      const month = String(date.getUTCMonth() + 1).padStart(2, '0')
      const day = String(date.getUTCDate()).padStart(2, '0')
      definitions.push({
        key: `date-${dayOffset}`,
        text: `${month}/${day}`,
        position: [xStart - 0.18, Y_FLOOR, zFor(dayOffset)],
        align: 'right',
      })
    }

    return definitions
  }, [])

  const initialTag = getTipTagTexture('0.0 °C', false)
  const triangleAsset = getAverageTriangleTexture()
  const avgLabelAsset = getLabelTexture('AVG')

  return (
    <SceneShell
      label="Stacked daily temperature line charts, one line per day, with today's line highlighted in front and drawn up to the current time."
      camera={CAMERA}
      autoRotateSpeed={0}
    >
      <TodayAnimator
        todayGeometry={todayGeometry}
        tipGeometry={tipGeometry}
        todayPoints={todayPoints}
        todayValues={todayValues}
        tagRef={tagRef}
        dottedRef={dottedRef}
        avgMarkerRef={avgMarkerRef}
        avgLabelRef={avgLabelRef}
        reducedMotion={reducedMotion}
      />

      <lineSegments geometry={gridGeometry} renderOrder={0}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.62}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </lineSegments>

      <lineSegments
        ref={dottedRef}
        geometry={averageLineGeometry}
        position={[0, yForTemperature(initialMean), 0]}
        renderOrder={1}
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

      <lineSegments geometry={historicalGeometry} renderOrder={2}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.9}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </lineSegments>

      {TODAY_THICKNESS_OFFSETS.map((offset, index) => (
        <lineSegments
          key={`today-${index}`}
          geometry={todayGeometry}
          position={[0, offset, 0]}
          renderOrder={3}
        >
          <lineBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.98}
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </lineSegments>
      ))}

      {TODAY_THICKNESS_OFFSETS.map((offset, index) => (
        <lineSegments
          key={`tip-${index}`}
          geometry={tipGeometry}
          position={[0, offset, 0]}
          renderOrder={4}
        >
          <lineBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.98}
            depthWrite={false}
            depthTest={false}
            toneMapped={false}
          />
        </lineSegments>
      ))}

      <sprite
        ref={avgLabelRef}
        renderOrder={5}
        position={[
          -X_HALF - 0.3,
          yForTemperature(initialMean),
          zFor(0),
        ]}
        scale={[0.3, 0.2, 1]}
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
        ref={avgMarkerRef}
        renderOrder={5}
        position={[
          -X_HALF,
          yForTemperature(initialMean),
          zFor(0),
        ]}
        scale={[0.07, 0.12, 1]}
      >
        <spriteMaterial
          map={triangleAsset.texture}
          color="#ffffff"
          transparent
          opacity={1}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      <sprite
        ref={tagRef}
        renderOrder={6}
        position={[todayPoints[0], todayPoints[1], todayPoints[2]]}
        scale={[1, 1, 1]}
      >
        <spriteMaterial
          map={initialTag.texture}
          color="#ffffff"
          transparent
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      {labels.map((label) => (
        <AxisLabel
          key={label.key}
          text={label.text}
          position={label.position}
          align={label.align}
        />
      ))}
    </SceneShell>
  )
}
