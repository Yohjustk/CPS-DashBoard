import { useEffect, useRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { useReducedMotion } from '../hooks/useReducedMotion'

export type CameraSpec = {
  position: [number, number, number]
  fov?: number
  target?: [number, number, number]
}

const DEFAULT_TARGET: [number, number, number] = [0, 0, 0]

type OrbitRigProps = {
  target: [number, number, number]
  autoRotateSpeed: number
}

function OrbitRig({ target, autoRotateSpeed }: OrbitRigProps) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const reducedMotion = useReducedMotion()
  const controlsRef = useRef<OrbitControls | null>(null)
  const interaction = useRef({ active: false, resumeAt: 0 })
  const [targetX, targetY, targetZ] = target

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement)
    controls.target.set(targetX, targetY, targetZ)
    controls.enablePan = false
    controls.enableZoom = false
    controls.enableDamping = true
    controls.dampingFactor = 0.085
    controls.rotateSpeed = 0.55
    controls.autoRotateSpeed = autoRotateSpeed
    controls.minPolarAngle = 0.28
    controls.maxPolarAngle = 2.55
    controls.autoRotate = false
    controls.update()
    controlsRef.current = controls

    const onStart = () => {
      interaction.current.active = true
      controls.autoRotate = false
    }
    const onEnd = () => {
      interaction.current.active = false
      interaction.current.resumeAt = performance.now() + 4200
    }
    controls.addEventListener('start', onStart)
    controls.addEventListener('end', onEnd)

    return () => {
      controls.removeEventListener('start', onStart)
      controls.removeEventListener('end', onEnd)
      controls.dispose()
      controlsRef.current = null
    }
  }, [camera, gl, targetX, targetY, targetZ, autoRotateSpeed])

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls) return
    controls.autoRotate =
      !reducedMotion &&
      !interaction.current.active &&
      performance.now() >= interaction.current.resumeAt
    controls.update()
  })

  return null
}

function LightRig() {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 8, 5]} intensity={1.65} />
      <directionalLight position={[-6, 3, -5]} intensity={0.4} />
    </>
  )
}

export type SceneShellProps = {
  label: string
  camera: CameraSpec
  autoRotateSpeed?: number
  lit?: boolean
  fog?: [number, number]
  children: ReactNode
}

export function SceneShell({
  label,
  camera,
  autoRotateSpeed = 0.32,
  lit = false,
  fog,
  children,
}: SceneShellProps) {
  const target = camera.target ?? DEFAULT_TARGET
  return (
    <div className="viz" role="group" aria-label={label} title="Drag to orbit">
      <Canvas
        flat
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        camera={{
          position: camera.position,
          fov: camera.fov ?? 30,
          near: 0.1,
          far: 80,
        }}
        onCreated={({ gl }) => gl.setClearAlpha(0)}
      >
        <OrbitRig target={target} autoRotateSpeed={autoRotateSpeed} />
        {lit ? <LightRig /> : null}
        {fog ? <fog attach="fog" args={['#000000', fog[0], fog[1]]} /> : null}
        {children}
      </Canvas>
    </div>
  )
}
