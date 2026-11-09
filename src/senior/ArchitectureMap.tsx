// The Senior Trader's desk as a live map, drawn with SVG and Web Animations like the Agent Mind (D-78): every flow
// core writes sends a dot along its edge, and a part of the desk that moved data in the last minute glows.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motionPath, particleLayer, spawn } from '../agent/mind/particles.ts'
import { reducedMotion } from '../components/motion.ts'
import { useNow } from '../data/live.ts'
import { formatQty, formatTime } from '../format.ts'
import { NODES, type Flow, type NodeActivity, type NodeId } from './model.ts'
import styles from './ArchitectureMap.module.css'

const ACTIVE_MS = 60_000
const LIT_MS = 1_200
// A poll's flows play out over the poll, as the Agent Mind's steps do (D-79).
const PLAY_MS = 2_400
const PLAY_STEP_MAX = 180
const MAX_PARTICLES = 24
// Below this width the columns turn into rows.
const WIDE_MIN = 900

const COLUMNS = ['Sources', 'Desks', "PolarBear's products", 'The trader', 'Gate and engine', 'Evidence']
// Each node's place down its column, in rows of the wide map, set so the busiest edges pass between boxes.
const ROW: Record<NodeId, number> = {
  src_world: 0.5, src_nse: 1.5, src_news: 2.5, src_prices: 3.5,
  desk_premarket: 0, desk_news: 1, desk_market: 2, desk_positions: 3, desk_risk: 4,
  p_edge: 0, p_research: 1, p_alerts: 2, p_strategy: 3, p_tradecheck: 4,
  trader: 2, gate: 0.5, engine: 3.5, evidence: 2,
}
// The desk's standing edges, drawn before any data moves; a flow between two other parts adds its own.
const EDGES: [NodeId, NodeId][] = [
  ['src_world', 'desk_premarket'], ['src_nse', 'desk_premarket'], ['src_nse', 'desk_news'], ['src_news', 'desk_news'],
  ['src_prices', 'desk_market'], ['src_prices', 'desk_positions'], ['src_prices', 'desk_risk'],
  ['desk_premarket', 'trader'], ['desk_news', 'trader'], ['desk_market', 'trader'], ['desk_positions', 'trader'], ['desk_risk', 'trader'],
  ['p_alerts', 'desk_market'], ['p_edge', 'trader'], ['trader', 'p_research'], ['p_research', 'trader'], ['trader', 'p_strategy'],
  ['p_strategy', 'evidence'], ['trader', 'trader'], ['trader', 'gate'], ['gate', 'engine'], ['engine', 'trader'],
  ['engine', 'p_tradecheck'], ['p_tradecheck', 'evidence'], ['engine', 'evidence'], ['trader', 'evidence'],
]

type Box = { id: NodeId; label: string; column: number; x: number; y: number; w: number; h: number }
type Layout = { width: number; height: number; wide: boolean; boxes: Map<NodeId, Box>; heads: { label: string; x: number; y: number }[] }

// Boxes in the order the eye reads them, column by column, so Tab moves through the map the same way.
const READING = [...NODES].sort((a, b) => a.column - b.column || ROW[a.id] - ROW[b.id])

const WIDE = { width: 1120, box: 148, height: 58, trader: 120, row: 84, top: 32 }
const NARROW = { width: 360, height: 52, trader: 60, row: 100, top: 20, gap: 6, most: 150 }

function layoutMap(wide: boolean): Layout {
  const boxes = new Map<NodeId, Box>()
  if (wide) {
    const step = (WIDE.width - WIDE.box) / 5
    for (const n of READING) {
      const h = n.id === 'trader' ? WIDE.trader : WIDE.height
      const y = WIDE.top + (ROW[n.id] + 0.5) * WIDE.row - h / 2
      boxes.set(n.id, { id: n.id, label: n.label, column: n.column, x: n.column * step, y, w: WIDE.box, h })
    }
    const heads = COLUMNS.map((label, c) => ({ label, x: c * step + WIDE.box / 2, y: 4 }))
    return { width: WIDE.width, height: WIDE.top + 5 * WIDE.row, wide, boxes, heads }
  }
  COLUMNS.forEach((_, c) => {
    const row = READING.filter((n) => n.column === c)
    const w = Math.min(NARROW.most, (NARROW.width - (row.length - 1) * NARROW.gap) / row.length)
    const left = (NARROW.width - row.length * w - (row.length - 1) * NARROW.gap) / 2
    row.forEach((n, i) => {
      const h = n.id === 'trader' ? NARROW.trader : NARROW.height
      boxes.set(n.id, { id: n.id, label: n.label, column: c, x: left + i * (w + NARROW.gap), y: c * NARROW.row + NARROW.top, w, h })
    })
  })
  const heads = COLUMNS.map((label, c) => ({ label, x: NARROW.width / 2, y: c * NARROW.row + 2 }))
  return { width: NARROW.width, height: 5 * NARROW.row + NARROW.top + NARROW.trader, wide, boxes, heads }
}

/** The edge from `a` to `b`: out of the side facing `b` and into the side facing `a`, or a loop for a box to itself. */
function edgePath(a: Box, b: Box, wide: boolean): string {
  const [ax, ay, bx, by] = [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2]
  if (a === b) {
    return wide
      ? `M ${a.x + a.w * 0.32} ${a.y} C ${a.x + a.w * 0.32} ${a.y - 40} ${a.x + a.w * 0.68} ${a.y - 40} ${a.x + a.w * 0.68} ${a.y}`
      : `M ${a.x + a.w} ${a.y + a.h * 0.3} C ${a.x + a.w + 36} ${a.y + a.h * 0.3} ${a.x + a.w + 36} ${a.y + a.h * 0.7} ${a.x + a.w} ${a.y + a.h * 0.7}`
  }
  if (a.column === b.column) {
    if (wide) return ay < by ? `M ${ax} ${a.y + a.h} L ${bx} ${b.y}` : `M ${ax} ${a.y} L ${bx} ${b.y + b.h}`
    return ax < bx ? `M ${a.x + a.w} ${ay} L ${b.x} ${by}` : `M ${a.x} ${ay} L ${b.x + b.w} ${by}`
  }
  const ahead = a.column < b.column
  if (wide) {
    const [x1, x2] = ahead ? [a.x + a.w, b.x] : [a.x, b.x + b.w]
    const dx = Math.max(28, Math.abs(x2 - x1) / 2) * (ahead ? 1 : -1)
    return `M ${x1} ${ay} C ${x1 + dx} ${ay} ${x2 - dx} ${by} ${x2} ${by}`
  }
  const [y1, y2] = ahead ? [a.y + a.h, b.y] : [a.y, b.y + b.h]
  const dy = Math.max(24, Math.abs(y2 - y1) / 2) * (ahead ? 1 : -1)
  return `M ${ax} ${y1} C ${ax} ${y1 + dy} ${bx} ${y2 - dy} ${bx} ${y2}`
}

const edgeKey = (from: NodeId, to: NodeId) => `${from}>${to}`

function describe(label: string, activity: NodeActivity): string {
  if (activity.count === 0) return `${label}: no flows yet`
  return `${label}: ${formatQty(activity.count)} flow${activity.count === 1 ? '' : 's'}, last at ${formatTime(activity.lastT ?? 0)}`
}

/** The frame's width, measured before the first paint and on every resize. */
function useWidth() {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = frame.current
    if (!el) return
    setWidth(el.clientWidth)
    const resize = new ResizeObserver(() => setWidth(el.clientWidth))
    resize.observe(el)
    return () => resize.disconnect()
  }, [])
  return { frame, width }
}

type Props = {
  nodes: Record<NodeId, NodeActivity>
  flows: Flow[]
  /** Flows before the first read are history: they count, but nothing moves for them. */
  loaded: boolean
  selected?: NodeId
  onSelect: (id: NodeId) => void
}

export function ArchitectureMap({ nodes, flows, loaded, selected, onSelect }: Props) {
  const { frame, width } = useWidth()
  const wide = width >= WIDE_MIN
  const layout = useMemo(() => layoutMap(wide), [wide])
  const scale = width > 0 ? Math.min(1, width / layout.width) : 1
  const now = useNow()
  const [arrived, setArrived] = useState<ReadonlyMap<NodeId, number>>(new Map())

  const edges = useMemo(() => {
    const pairs = new Map(EDGES.map(([from, to]) => [edgeKey(from, to), [from, to] as const]))
    for (const f of flows) pairs.set(edgeKey(f.from, f.to), [f.from, f.to])
    return [...pairs].map(([key, [from, to]]) => ({ key, d: edgePath(layout.boxes.get(from)!, layout.boxes.get(to)!, layout.wide) }))
  }, [flows, layout])

  const links = useRef<SVGSVGElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const played = useRef<number>(undefined)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    if (!loaded) return
    const before = played.current
    played.current = flows.length
    if (before === undefined || flows.length <= before) return
    const fresh = flows.slice(before).slice(-MAX_PARTICLES)
    const step = Math.min(PLAY_STEP_MAX, PLAY_MS / fresh.length)
    const paths = new Map(edges.map((e) => [e.key, e.d]))
    const later = (run: () => void, ms: number) => {
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        run()
      }, ms)
      timers.current.add(timer)
    }
    fresh.forEach((flow, i) => later(() => {
      const key = edgeKey(flow.from, flow.to)
      setArrived((seen) => new Map(seen).set(flow.from, Date.now()).set(flow.to, Date.now()))
      const edge = links.current?.querySelector(`[data-edge="${CSS.escape(key)}"]`)
      edge?.setAttribute('data-lit', '')
      later(() => edge?.removeAttribute('data-lit'), LIT_MS)
      const el = layer.current
      if (el && !reducedMotion() && motionPath() && el.childElementCount < MAX_PARTICLES) spawn(el, paths.get(key) ?? '', undefined, flow.failed ? 'failed' : 'done')
    }, i * step))
  }, [flows, edges, loaded])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])

  const active = (id: NodeId) => now - Math.max(nodes[id].lastT ?? 0, arrived.get(id) ?? 0) < ACTIVE_MS
  return (
    <div ref={frame} className={styles.frame} style={{ height: layout.height * scale }} data-wide={wide || undefined} role="group" aria-label="Parts of the desk">
      <div
        className={styles.world}
        style={{ width: layout.width, height: layout.height, transform: `translateX(${Math.max(0, (width - layout.width * scale) / 2)}px) scale(${scale})` }}
      >
        <svg ref={links} className={styles.links} width={layout.width} height={layout.height} aria-hidden="true">
          {edges.map((e) => <path key={e.key} data-edge={e.key} className={styles.edge} d={e.d} />)}
        </svg>
        {/* Under the boxes, so a dot passes behind a part its edge only runs past. */}
        <div ref={layer} className={particleLayer} aria-hidden="true" />
        {layout.heads.map((head) => (
          <span key={head.label} className={styles.head} style={{ left: head.x, top: head.y }} aria-hidden="true">{head.label}</span>
        ))}
        {[...layout.boxes.values()].map((box) => {
          const activity = nodes[box.id]
          return (
            <button
              key={box.id}
              type="button"
              className={styles.node}
              data-id={box.id}
              data-column={box.column}
              data-active={active(box.id) || undefined}
              aria-pressed={selected === box.id}
              aria-label={describe(box.label, activity)}
              style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
              onClick={() => onSelect(box.id)}
            >
              <span className={styles.label}>{box.label}</span>
              <span className={styles.count}>{formatQty(activity.count)}</span>
              {activity.lastT !== null && <time className={styles.time}>{formatTime(activity.lastT)}</time>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
