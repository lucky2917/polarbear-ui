import { useEffect, useRef } from 'react'
import styles from './AuroraField.module.css'

// rAF timestamps jitter; without the slack a 60 Hz display would drop to 20 fps.
const MIN_FRAME_MS = 1000 / 30 - 2

const RIBBONS = [
  { y: 0.45, amplitude: 0.16, waves: 1.3, speed: 0.00011, phase: 0, from: '--aurora-a', to: '--aurora-b' },
  { y: 0.6, amplitude: 0.12, waves: 0.9, speed: -0.00008, phase: 2, from: '--aurora-b', to: '--aurora-a' },
]

function draw(canvas: HTMLCanvasElement, ms: number): void {
  const ratio = devicePixelRatio
  const width = canvas.clientWidth * ratio
  const height = canvas.clientHeight * ratio
  if (!width || !height) return
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  const ctx = canvas.getContext('2d')!
  const style = getComputedStyle(canvas)
  ctx.clearRect(0, 0, width, height)
  ctx.globalAlpha = 0.25
  ctx.lineWidth = height * 0.22
  ctx.lineCap = 'round'
  for (const ribbon of RIBBONS) {
    const gradient = ctx.createLinearGradient(0, 0, width, 0)
    gradient.addColorStop(0, style.getPropertyValue(ribbon.from))
    gradient.addColorStop(1, style.getPropertyValue(ribbon.to))
    ctx.strokeStyle = gradient
    ctx.beginPath()
    for (let x = 0; x <= width; x += 8 * ratio) {
      const angle = (x / width) * ribbon.waves * 2 * Math.PI + ms * ribbon.speed + ribbon.phase
      ctx.lineTo(x, height * (ribbon.y + ribbon.amplitude * Math.sin(angle)))
    }
    ctx.stroke()
  }
}

export function AuroraBand({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const still = () => draw(canvas, 0)
      still()
      addEventListener('resize', still)
      return () => removeEventListener('resize', still)
    }

    let frame = 0
    let last = -Infinity
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      if (now - last < MIN_FRAME_MS) return
      last = now
      draw(canvas, now)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={ref} aria-hidden="true" className={[styles.field, styles.band, className].filter(Boolean).join(' ')} />
}
