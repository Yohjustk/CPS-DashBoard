import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useNow } from '../hooks/useNow'
import {
  OCCUPANCY_CAPACITY,
  occupancyForTime,
} from '../model/occupancySeries'
import { segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const CELL = 0.54
const COLS = 5
const ROWS = 3
const GRID_X = (COLS * CELL) / 2
const GRID_Z = (ROWS * CELL) / 2
const FIGURE_HEIGHT = 1.25
const SOURCE_WIDTH = 286
const SOURCE_HEIGHT = 800
const SOURCE_PADDING = 12
const TEXTURE_WIDTH = SOURCE_WIDTH + SOURCE_PADDING * 2
const TEXTURE_HEIGHT = SOURCE_HEIGHT + SOURCE_PADDING * 2
const FIGURE_WIDTH = FIGURE_HEIGHT * (TEXTURE_WIDTH / TEXTURE_HEIGHT)
const FIGURE_Y = FIGURE_HEIGHT * (0.5 - SOURCE_PADDING / TEXTURE_HEIGHT)
const HEAD_WORLD_Y =
  FIGURE_Y +
  (0.5 - (SOURCE_PADDING + 61.673) / TEXTURE_HEIGHT) * FIGURE_HEIGHT
const HEAD_WORLD_RADIUS = (59.673 / TEXTURE_HEIGHT) * FIGURE_HEIGHT
const LEADER_HEAD_GAP_PX = 6
const TOTAL_WORLD_Y = 1.75
const TOTAL_PORT_OFFSET_PX = 0
const GRID_SHADE = 0.18
const BORDER_SHADE = 0.3

const CAMERA = {
  position: [0, 4.08, 3.55] as [number, number, number],
  fov: 30,
  target: [0, 1.34, 0.5] as [number, number, number],
}

const BODY_PATH =
  'M281.643,244.433c-3.135-68.89-86.552-92.808-138.645-92.808c-52.093,0-135.51,23.918-138.645,92.808 C1.767,301.262,0.005,410.62,0.994,469.14c0.214,12.686,10.865,22.689,23.54,22.108c11.748-0.538,21.102-10.026,21.472-21.781 l4.555-144.621c0.988-4.729,7.948-4.009,7.948,0.821L63.151,469.6l10.921,301.399c0.56,15.462,13.55,27.543,29.012,26.983h0.001 c14.624-0.53,26.377-12.227,26.977-26.848l5.138-265.617c0.373-4.812,3.28-7.165,7.797-7.165c4.518,0,7.425,2.353,7.798,7.165 l5.138,265.617c0.601,14.621,12.353,26.318,26.978,26.848l0,0c15.462,0.56,28.452-11.521,29.012-26.983L222.844,469.6 l4.643-143.932c0-4.83,6.96-5.55,7.948-0.821l4.555,144.621c0.37,11.754,9.725,21.243,21.472,21.781 c12.676,0.581,23.327-9.421,23.54-22.108C285.991,410.62,284.229,301.262,281.643,244.433z'

const HEAD_MATRIX: [number, number, number, number, number, number] = [
  0.2064, -0.9785, 0.9785, 0.2064, 53.1418, 188.8644,
]

type Slot = {
  col: number
  row: number
  x: number
  z: number
  distance: number
}

function buildSlots(): Slot[] {
  const slots: Slot[] = []
  for (let row = -1; row <= 1; row += 1) {
    for (let col = -2; col <= 2; col += 1) {
      slots.push({
        col,
        row,
        x: col * CELL,
        z: row * CELL,
        distance: col * col + row * row,
      })
    }
  }
  slots.sort(
    (a, b) => a.distance - b.distance || a.row - b.row || a.col - b.col,
  )
  return slots.slice(0, OCCUPANCY_CAPACITY)
}

const SLOTS = buildSlots()

let silhouetteTexture: THREE.CanvasTexture | null = null

function getSilhouetteTexture(): THREE.CanvasTexture {
  if (silhouetteTexture) return silhouetteTexture

  const pixelScale = 2
  const canvas = document.createElement('canvas')
  canvas.width = TEXTURE_WIDTH * pixelScale
  canvas.height = TEXTURE_HEIGHT * pixelScale
  const context = canvas.getContext('2d')
  if (context) {
    context.scale(pixelScale, pixelScale)

    const drawHead = (fill: boolean) => {
      context.save()
      context.translate(SOURCE_PADDING, SOURCE_PADDING)
      context.transform(...HEAD_MATRIX)
      context.beginPath()
      context.ellipse(142.998, 61.673, 59.673, 59.673, 0, 0, Math.PI * 2)
      context.closePath()
      if (fill) context.fill()
      else context.stroke()
      context.restore()
    }

    const bodyPath = new Path2D(BODY_PATH)
    const drawBody = (fill: boolean) => {
      context.save()
      context.translate(SOURCE_PADDING, SOURCE_PADDING)
      if (fill) context.fill(bodyPath)
      else context.stroke(bodyPath)
      context.restore()
    }

    context.lineWidth = 8
    context.lineJoin = 'round'
    context.lineCap = 'round'
    context.strokeStyle = '#ffffff'
    drawHead(false)
    drawBody(false)

    context.fillStyle = '#000000'
    drawHead(true)
    drawBody(true)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  silhouetteTexture = texture
  return texture
}

type OccupantProps = {
  x: number
  z: number
  texture: THREE.CanvasTexture
}

function Occupant({ x, z, texture }: OccupantProps) {
  const meshRef = useRef<THREE.Mesh>(null)

  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return
    mesh.rotation.y = Math.atan2(camera.position.x - x, camera.position.z - z)
  })

  return (
    <mesh
      ref={meshRef}
      position={[x, FIGURE_Y, z]}
      frustumCulled={false}
      renderOrder={2}
    >
      <planeGeometry args={[FIGURE_WIDTH, FIGURE_HEIGHT]} />
      <meshBasicMaterial
        map={texture}
        alphaTest={0.5}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  )
}

type LeaderBridgeProps = {
  slots: Slot[]
  lineRefs: RefObject<Array<SVGPathElement | null>>
  nodeRefs: RefObject<Array<SVGRectElement | null>>
  svgRef: RefObject<SVGSVGElement | null>
  totalRef: RefObject<HTMLDivElement | null>
}

function OccupancyLeaderBridge({
  slots,
  lineRefs,
  nodeRefs,
  svgRef,
  totalRef,
}: LeaderBridgeProps) {
  const scratch = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera }) => {
    const svg = svgRef.current
    if (!svg) return
    const svgRect = svg.getBoundingClientRect()
    if (svgRect.width <= 0 || svgRect.height <= 0) return

    scratch.set(0, TOTAL_WORLD_Y, 0).project(camera)
    const anchorX = (scratch.x * 0.5 + 0.5) * svgRect.width
    const anchorY = (-scratch.y * 0.5 + 0.5) * svgRect.height

    const total = totalRef.current
    if (total) {
      total.style.left = `${anchorX.toFixed(1)}px`
      total.style.top = `${(anchorY + TOTAL_PORT_OFFSET_PX).toFixed(1)}px`
    }

    slots.forEach((slot, index) => {
      const line = lineRefs.current?.[index]
      scratch.set(slot.x, HEAD_WORLD_Y + HEAD_WORLD_RADIUS, slot.z).project(camera)
      const startX = (scratch.x * 0.5 + 0.5) * svgRect.width
      const startY =
        (-scratch.y * 0.5 + 0.5) * svgRect.height - LEADER_HEAD_GAP_PX

      const node = nodeRefs.current?.[index]
      if (node) {
        node.setAttribute('x', (startX - 2.5).toFixed(1))
        node.setAttribute('y', (startY - 2.5).toFixed(1))
      }

      if (!line) return
      const rise = Math.max(4, startY - anchorY)
      const handle = rise * 0.45
      line.setAttribute(
        'd',
        `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${startX.toFixed(1)} ${(startY - handle).toFixed(1)}, ${anchorX.toFixed(1)} ${(anchorY + handle).toFixed(1)}, ${anchorX.toFixed(1)} ${anchorY.toFixed(1)}`,
      )
    })
  })

  return null
}

export function OccupancySilhouettes() {
  const now = useNow(1000)
  const count = occupancyForTime(now)
  const texture = useMemo(() => getSilhouetteTexture(), [])
  const lineRefs = useRef<Array<SVGPathElement | null>>([])
  const nodeRefs = useRef<Array<SVGRectElement | null>>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const totalRef = useRef<HTMLDivElement>(null)

  const gridGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const colors: number[] = []
    const add = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      shade: number,
    ) => {
      positions.push(x1, 0, z1, x2, 0, z2)
      colors.push(shade, shade, shade, shade, shade, shade)
    }

    for (let col = 0; col <= COLS; col += 1) {
      const x = -GRID_X + col * CELL
      const shade =
        col === 0 || col === COLS ? BORDER_SHADE : GRID_SHADE
      add(x, -GRID_Z, x, GRID_Z, shade)
    }
    for (let row = 0; row <= ROWS; row += 1) {
      const z = -GRID_Z + row * CELL
      const shade =
        row === 0 || row === ROWS ? BORDER_SHADE : GRID_SHADE
      add(-GRID_X, z, GRID_X, z, shade)
    }

    return segmentsToGeometry(positions, colors)
  }, [])

  const visibleSlots = SLOTS.slice(0, count)

  return (
    <div className="occupancy-field">
      <svg
        ref={svgRef}
        className="occupancy-leaders"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        {visibleSlots.map((slot, index) => (
          <path
            key={`${slot.col}-${slot.row}`}
            ref={(node) => {
              lineRefs.current[index] = node
            }}
            className="occupancy-leaders__line"
          />
        ))}
      </svg>

      <SceneShell
        label={`${count} of ${OCCUPANCY_CAPACITY} people standing as white-outlined black silhouettes on a perspective floor grid, filling outward from the centre, with leader lines from each head to the total count.`}
        camera={CAMERA}
        autoRotateSpeed={0}
      >
        <lineSegments geometry={gridGeometry} renderOrder={0}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.72}
            depthWrite={false}
            toneMapped={false}
          />
        </lineSegments>

        {visibleSlots.map((slot) => (
          <Occupant
            key={`${slot.col}-${slot.row}`}
            x={slot.x}
            z={slot.z}
            texture={texture}
          />
        ))}

        <OccupancyLeaderBridge
          slots={visibleSlots}
          lineRefs={lineRefs}
          nodeRefs={nodeRefs}
          svgRef={svgRef}
          totalRef={totalRef}
        />
      </SceneShell>

      <svg className="occupancy-leader-nodes" aria-hidden="true">
        {visibleSlots.map((slot, index) => (
          <rect
            key={`${slot.col}-${slot.row}`}
            ref={(node) => {
              nodeRefs.current[index] = node
            }}
            className="occupancy-leader-node"
            width={5}
            height={5}
          />
        ))}
      </svg>

      <div ref={totalRef} className="occupancy-total" aria-hidden="true">
        <span className="occupancy-total__port" />
        <span className="occupancy-total__label">TOTAL</span>
        <span className="occupancy-total__value">{count}</span>
        <span className="occupancy-total__unit">
          / {OCCUPANCY_CAPACITY}人
        </span>
      </div>
    </div>
  )
}
