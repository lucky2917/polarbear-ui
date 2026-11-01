// The live pipeline: every stage from the exchange to a forecast on screen, each with what the
// engine measures right now. Particles flow along an edge only while that stage is working,
// and as densely as its measured rate; with reduced motion the busy edges are lit instead.

import { useEffect, useRef } from 'react'
import styles from './Pipeline.module.css'

export type NodeSpec = { id: string; x: number; y: number; title: string; sub?: string; metric?: string; model?: boolean; busy?: boolean }
export type EdgeSpec = { from: string; to: string; activity: number }

export const VIEW = { width: 1200, height: 860 }
const NODE = { width: 196, height: 66 }
const COLUMNS = [
  { x: 110, label: 'Sources' },
  { x: 355, label: 'Engine and store' },
  { x: 600, label: 'Inputs and tools' },
  { x: 845, label: 'Our models and rules' },
  { x: 1090, label: 'What you use' },
]
const MAX_PARTICLES_PER_SEC = 7
/** Dots move at one speed, in diagram units a second, so short edges do not bunch them up. */
const SPEED = 260

type Point = { x: number; y: number }
type Curve = [Point, Point, Point, Point]

function curveOf(a: NodeSpec, b: NodeSpec): Curve {
  const forward = b.x > a.x
  const start = forward ? { x: a.x + NODE.width / 2, y: a.y } : { x: a.x, y: a.y + NODE.height / 2 }
  const end = forward ? { x: b.x - NODE.width / 2, y: b.y } : { x: b.x, y: b.y - NODE.height / 2 }
  const bend = forward ? (end.x - start.x) / 2 : (end.y - start.y) / 2
  return forward
    ? [start, { x: start.x + bend, y: start.y }, { x: end.x - bend, y: end.y }, end]
    : [start, { x: start.x, y: start.y + bend }, { x: end.x, y: end.y - bend }, end]
}

export function pointOn([p0, p1, p2, p3]: Curve, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y }
}

export function lengthOf(curve: Curve): number {
  let length = 0
  let prev = curve[0]
  for (let i = 1; i <= 16; i++) {
    const next = pointOn(curve, i / 16)
    length += Math.hypot(next.x - prev.x, next.y - prev.y)
    prev = next
  }
  return length
}

const pathOf = ([p0, p1, p2, p3]: Curve) => `M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`

function Particles({ curves }: { curves: { curve: Curve; length: number; activity: number }[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(curves)
  useEffect(() => {
    latest.current = curves
  }, [curves])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const flying: { edge: number; t: number }[] = []
    const owed: number[] = []
    let last = performance.now()
    let frame = 0
    const colourA = getComputedStyle(el).getPropertyValue('--aurora-a').trim()
    const colourB = getComputedStyle(el).getPropertyValue('--aurora-b').trim()
    const draw = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const ratio = devicePixelRatio
      const { width, height } = el.getBoundingClientRect()
      if (el.width !== Math.round(width * ratio)) el.width = Math.round(width * ratio)
      if (el.height !== Math.round(height * ratio)) el.height = Math.round(height * ratio)
      const scale = (width / VIEW.width) * ratio
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, VIEW.width, VIEW.height)
      latest.current.forEach(({ activity }, i) => {
        owed[i] = (owed[i] ?? Math.random()) + activity * MAX_PARTICLES_PER_SEC * dt
        while (owed[i] >= 1) {
          owed[i] -= 1
          flying.push({ edge: i, t: 0 })
        }
      })
      for (let i = flying.length - 1; i >= 0; i--) {
        const p = flying[i]
        const edge = latest.current[p.edge]
        p.t += edge ? (dt * SPEED) / edge.length : 1
        const curve = edge?.curve
        if (!curve || p.t >= 1) {
          flying.splice(i, 1)
          continue
        }
        const at = pointOn(curve, p.t)
        ctx.beginPath()
        ctx.fillStyle = p.t < 0.5 ? colourA : colourB
        ctx.globalAlpha = Math.sin(p.t * Math.PI)
        ctx.arc(at.x, at.y, 3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvas} className={styles.particles} aria-hidden="true" />
}

export function PipelineDiagram({ nodes, edges }: { nodes: NodeSpec[]; edges: EdgeSpec[] }) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const curves = edges.flatMap((e) => {
    const a = byId.get(e.from)
    const b = byId.get(e.to)
    if (!a || !b) return []
    const curve = curveOf(a, b)
    return [{ ...e, curve, length: lengthOf(curve) }]
  })
  return (
    <div className={styles.diagram}>
      <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} className={styles.svg} role="img" aria-label="How data flows through the engine and our models">
        <defs>
          <linearGradient id="pb-aurora" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" className={styles.stopA} />
            <stop offset="1" className={styles.stopB} />
          </linearGradient>
        </defs>
        {COLUMNS.map((c) => (
          <text key={c.label} x={c.x} y={18} className={styles.column}>{c.label}</text>
        ))}
        {curves.map((c) => (
          <path key={`${c.from}-${c.to}`} d={pathOf(c.curve)} className={styles.edge} data-busy={c.activity > 0} />
        ))}
        {nodes.map((n) => (
          <g key={n.id} transform={`translate(${n.x - NODE.width / 2} ${n.y - NODE.height / 2})`} className={styles.node} data-model={n.model ?? false} data-busy={n.busy ?? false}>
            <rect width={NODE.width} height={NODE.height} rx={6} />
            <text x={12} y={21} className={styles.title}>{n.title}</text>
            {n.sub && <text x={12} y={38} className={styles.sub}>{n.sub}</text>}
            {n.metric && <text x={12} y={56} className={styles.metric}>{n.metric}</text>}
          </g>
        ))}
      </svg>
      <Particles curves={curves} />
    </div>
  )
}

/** The same stages as a list, for phones where the diagram would be unreadably small. */
export function PipelineList({ nodes }: { nodes: NodeSpec[] }) {
  return (
    <ul className={styles.list} aria-label="Pipeline stages">
      {nodes.map((n) => (
        <li key={n.id} className={styles.listItem} data-model={n.model ?? false} data-busy={n.busy ?? false}>
          <span className={styles.listTitle}>{n.title}</span>
          {n.sub && <span className={styles.listSub}>{n.sub}</span>}
          {n.metric && <span className={styles.listMetric}>{n.metric}</span>}
        </li>
      ))}
    </ul>
  )
}
