import { useEffect, useRef } from 'react'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { PM25_LIMIT } from '../model/pm25Series'

const MAX_PARTICLES = 480
const DANGER_COLOR = '#ff3b30'

type FlowParticle = {
  x: number
  y: number
  speed: number
  radius: number
  alpha: number
  drift: number
  driftFreq: number
  phase: number
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildParticles(): FlowParticle[] {
  const random = createRandom(259835)
  const particles: FlowParticle[] = []
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    particles.push({
      x: random(),
      y: 0.08 + random() * 0.84,
      speed: 0.52 + random() * 0.95,
      radius: 0.45 + Math.pow(random(), 2.2) * 1.1,
      alpha: 0.14 + random() * 0.44,
      drift: 2 + random() * 8,
      driftFreq: 0.55 + random() * 1.35,
      phase: random() * Math.PI * 2,
    })
  }
  return particles
}

function particleCount(ratio: number): number {
  return Math.min(
    MAX_PARTICLES,
    Math.max(8, Math.round(12 + 420 * Math.pow(ratio, 1.15))),
  )
}

function flowSpeed(ratio: number): number {
  return 18 + 250 * Math.pow(ratio, 1.35)
}

export function Pm25FlowParticles({
  value,
  danger = false,
}: {
  value: number
  danger?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  const ratio = Math.min(1, Math.max(0, value / PM25_LIMIT))
  const ratioRef = useRef(ratio)
  const dangerRef = useRef(danger)
  const staticRedrawRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    ratioRef.current = ratio
  }, [ratio])

  useEffect(() => {
    dangerRef.current = danger
  }, [danger])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const particles = buildParticles()
    let width = 1
    let height = 1
    let frame = 0
    let last = 0
    let elapsed = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const render = (dt: number) => {
      context.clearRect(0, 0, width, height)
      const currentRatio = Math.min(1, Math.max(0, ratioRef.current))
      const count = particleCount(currentRatio)
      const speedPx = flowSpeed(currentRatio)
      context.fillStyle = dangerRef.current ? DANGER_COLOR : '#ffffff'
      if (!reducedMotion) elapsed += dt

      for (let i = 0; i < count; i += 1) {
        const particle = particles[i]
        if (!reducedMotion && dt > 0) {
          particle.x += (speedPx * particle.speed * dt) / width
          if (particle.x > 1.06) particle.x -= 1.12
        }

        const px = particle.x * width
        if (px < -8 || px > width + 8) continue
        const py =
          particle.y * height +
          Math.sin(elapsed * particle.driftFreq + particle.phase) *
            particle.drift
        const alpha = particle.alpha * (0.72 + 0.28 * currentRatio)

        context.globalAlpha = alpha
        context.beginPath()
        context.arc(px, py, particle.radius, 0, Math.PI * 2)
        context.fill()
      }
      context.globalAlpha = 1
    }

    const onResize = () => {
      resize()
      render(0)
    }

    resize()
    render(0)

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(onResize)
      resizeObserver.observe(canvas)
    } else {
      window.addEventListener('resize', onResize)
    }

    if (reducedMotion) {
      staticRedrawRef.current = onResize
      return () => {
        staticRedrawRef.current = null
        resizeObserver?.disconnect()
        window.removeEventListener('resize', onResize)
      }
    }

    staticRedrawRef.current = null
    last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      render(dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [reducedMotion])

  useEffect(() => {
    if (reducedMotion) staticRedrawRef.current?.()
  }, [ratio, danger, reducedMotion])

  return (
    <div className="pm25-flow" aria-hidden="true">
      <canvas ref={canvasRef} className="pm25-flow__canvas" />
    </div>
  )
}
