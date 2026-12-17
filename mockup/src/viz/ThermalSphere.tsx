import { useMemo } from 'react'
import * as THREE from 'three'
import type { TemperatureModel } from '../model/temperature'
import { getDotTexture, gray, segmentsToGeometry, useBufferGeometry } from './geometry'
import { SceneShell } from './SceneShell'

const RADIUS = 2.02
const LAT_LINES = 13
const MERIDIANS = 28
const RING_SEGMENTS = 72
const MERIDIAN_SEGMENTS = 40
const TILT: [number, number, number] = [0.32, 0, 0.18]

function surfacePoint(
  model: TemperatureModel,
  lon: number,
  lat: number,
  extraRadius = 0,
): { position: [number, number, number]; shade: number } {
  const u = ((lon / (Math.PI * 2)) % 1 + 1) % 1
  const v = (lat + Math.PI / 2) / Math.PI
  const t = model.normalized(u, v)
  const radius = RADIUS * (0.82 + 0.36 * t) + extraRadius
  const cosLat = Math.cos(lat)
  return {
    position: [
      radius * cosLat * Math.cos(lon),
      radius * Math.sin(lat),
      radius * cosLat * Math.sin(lon),
    ],
    shade: gray(0.14 + 0.86 * t)[0],
  }
}

export function ThermalSphere({ model }: { model: TemperatureModel }) {
  const wireGeometry = useBufferGeometry(() => {
    const positions: number[] = []
    const colors: number[] = []

    const addVertex = (lon: number, lat: number) => {
      const { position, shade } = surfacePoint(model, lon, lat)
      positions.push(position[0], position[1], position[2])
      colors.push(shade, shade, shade)
    }

    for (let li = 0; li < LAT_LINES; li += 1) {
      const lat = (-74 + (li * 148) / (LAT_LINES - 1)) * (Math.PI / 180)
      for (let s = 0; s < RING_SEGMENTS; s += 1) {
        const lonA = (s / RING_SEGMENTS) * Math.PI * 2
        const lonB = ((s + 1) / RING_SEGMENTS) * Math.PI * 2
        addVertex(lonA, lat)
        addVertex(lonB, lat)
      }
    }

    for (let mi = 0; mi < MERIDIANS; mi += 1) {
      const lon = (mi / MERIDIANS) * Math.PI * 2
      for (let s = 0; s < MERIDIAN_SEGMENTS; s += 1) {
        const latA = -Math.PI / 2 + (s / MERIDIAN_SEGMENTS) * Math.PI
        const latB = -Math.PI / 2 + ((s + 1) / MERIDIAN_SEGMENTS) * Math.PI
        addVertex(lon, latA)
        addVertex(lon, latB)
      }
    }

    return segmentsToGeometry(positions, colors)
  }, [model])

  const marker = useMemo(() => {
    let best = { lon: 0, lat: 0, value: -Infinity }
    for (let li = 0; li <= 24; li += 1) {
      const lat = -Math.PI / 2 + (li / 24) * Math.PI
      for (let mi = 0; mi < 72; mi += 1) {
        const lon = (mi / 72) * Math.PI * 2
        const u = mi / 72
        const v = (lat + Math.PI / 2) / Math.PI
        const value = model.sample(u, v)
        if (value > best.value) best = { lon, lat, value }
      }
    }
    const point = surfacePoint(model, best.lon, best.lat, 0.1)
    const anchor = surfacePoint(model, best.lon, best.lat, 0.02)
    return {
      position: point.position,
      anchor: anchor.position,
    }
  }, [model])

  const markerLineGeometry = useBufferGeometry(
    () => segmentsToGeometry([...marker.anchor, ...marker.position]),
    [marker],
  )

  const dotTexture = getDotTexture()

  return (
    <SceneShell
      label="Wireframe thermal sphere with lumpy relief and brightness mapping temperature around a closed surface."
      camera={{ position: [0, 1.6, 9.4], fov: 30, target: [0, 0, 0] }}
      autoRotateSpeed={0.42}
      fog={[8.6, 18]}
    >
      <group rotation={TILT}>
        <mesh>
          <sphereGeometry args={[RADIUS * 0.8, 48, 32]} />
          <meshBasicMaterial color="#000000" />
        </mesh>

        <lineSegments geometry={wireGeometry}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.88}
            depthWrite={false}
            toneMapped={false}
          />
        </lineSegments>

        <lineSegments geometry={markerLineGeometry}>
          <lineBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} toneMapped={false} />
        </lineSegments>

        <sprite position={marker.position} scale={[0.42, 0.42, 1]}>
          <spriteMaterial
            map={dotTexture}
            color="#ffffff"
            transparent
            opacity={0.9}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </sprite>
        <mesh position={marker.position}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>
    </SceneShell>
  )
}
