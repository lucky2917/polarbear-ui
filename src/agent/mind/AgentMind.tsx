// Platform contract section 11, "Agent Mind": the agents' session as a live tree, drawn only from the steps core wrote.

import { Maximize, Minus, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react'
import { Button } from '../../components/Button.tsx'
import { ErrorState } from '../../components/ErrorState.tsx'
import { reducedMotion } from '../../components/motion.ts'
import { Segmented } from '../../components/Segmented.tsx'
import { Skeleton } from '../../components/Skeleton.tsx'
import { sparkPoints } from '../../portfolio/curve.ts'
import { session as sessionPhase, useValue } from '../../data/live.ts'
import { formatTime } from '../../format.ts'
import { istToday } from '../../predictions/describe.ts'
import type { MindNode, MindNodes, MindState } from './events.ts'
import { dotAt, layoutMind, type Box, type Layout } from './layout.ts'
import { NodeDetail } from './NodeDetail.tsx'
import { boxPnl, buildTree, dayPnl, dayPnlText, handOff, INPUTS, stageName, story, type MindTree } from './tree.ts'
import { useMind } from './useMind.ts'
import { useViewport } from './viewport.ts'
import styles from './AgentMind.module.css'

const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const ALL = 'all'
const MAIN_AGENT = 'main'
const PARTICLE_MS = 1_100
const MAX_PARTICLES = 16
const REVEAL_STEP_MS = 70
const SPARK = { width: 110, height: 12 }
const STATE_TEXT: Record<MindState, string> = { running: 'running', done: 'done', failed: 'failed', skipped: 'skipped' }

const narrowQuery = '(max-width: 767px)'
const subscribeNarrow = (listener: () => void) => {
  const query = matchMedia(narrowQuery)
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}
const useNarrow = () => useSyncExternalStore(subscribeNarrow, () => matchMedia(narrowQuery).matches)

const motionPath = () => typeof CSS !== 'undefined' && CSS.supports('offset-path', 'path("M 0 0 L 1 1")')

function Glyph({ state }: { state: MindState }) {
  return (
    <svg className={styles.glyph} data-state={state} viewBox="0 0 16 16" aria-hidden="true">
      <circle className={styles.ring} cx="8" cy="8" r="6.5" />
      {state === 'running' && <circle className={styles.core} cx="8" cy="8" r="2.5" />}
      {state === 'done' && <path key="done" className={styles.tick} d="M4.6 8.3 7 10.6 11.4 5.8" pathLength={1} />}
      {state === 'failed' && <path d="M5.6 5.6 10.4 10.4 M10.4 5.6 5.6 10.4" />}
      {state === 'skipped' && <path d="M5.2 8 H10.8" />}
    </svg>
  )
}

function Spark({ notes }: { notes: MindNode[] }) {
  const values = notes.map((n) => (typeof n.data.dayPnl === 'number' ? n.data.dayPnl : NaN)).filter(Number.isFinite)
  const line = sparkPoints(values, SPARK.width, SPARK.height)
  if (!line) return null
  return (
    <svg className={styles.spark} viewBox={`0 0 ${SPARK.width} ${SPARK.height}`} preserveAspectRatio="none" data-sign={Math.sign(values.at(-1) ?? 0)} aria-hidden="true">
      <polyline points={line} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const describe = (box: Box) => {
  const n = box.node
  return [`${stageName(n.stage)}: ${n.label ?? ''}`, STATE_TEXT[n.state], n.detail].filter(Boolean).join('. ')
}

function BoxBody({ box, compact }: { box: Box; compact: boolean }) {
  const n = box.node
  const said = handOff(n, box.branch)
  switch (box.kind) {
    case 'leaf':
      return (
        <>
          <Glyph state={n.state} />
          <span className={styles.leafLabel}>{n.label}</span>
          {said && <span className={styles.leafSaid}>{said}</span>}
        </>
      )
    case 'agent': {
      const pnl = box.branch && dayPnl(box.branch)
      return (
        <>
          <span className={styles.head}><Glyph state={n.state} /><span className={styles.title}>{n.label}</span></span>
          <span className={styles.said}>{said}</span>
          {pnl !== undefined ? (
            <span className={styles.pnl} data-sign={Math.sign(Math.round(pnl))} title={dayPnlText(pnl, typeof n.data.capital === 'number' ? n.data.capital : undefined)}>
              {boxPnl(pnl, typeof n.data.capital === 'number' ? n.data.capital : undefined)}
            </span>
          ) : (
            n.detail && <span className={styles.detail}>{n.detail}</span>
          )}
        </>
      )
    }
    case 'step':
      if (compact) {
        return (
          <>
            <Glyph state={n.state} />
            <span className={styles.stepName}>{stageName(box.step?.stage)}</span>
            <span className={styles.stepSaid}>{said ?? n.detail}</span>
            {box.step?.stage === 'orders' && box.branch?.orders.map((o, i) => (
              <span key={o.id} className={styles.dot} data-state={o.state} style={{ left: dotAt(i).x, top: dotAt(i).y }} />
            ))}
            {box.step?.stage === 'watch' && <Spark notes={box.step.notes} />}
          </>
        )
      }
      return (
        <>
          <span className={styles.head}><Glyph state={n.state} /><span className={styles.eyebrow}>{stageName(box.step?.stage)}</span>
            <time className={styles.time}>{formatTime(n.t)}</time></span>
          <span className={styles.title}>{box.step?.stage === 'watch' ? `${box.step.notes.length} notes through the day` : n.label}</span>
          <span className={styles.detail}>{n.detail}</span>
          {box.step?.stage === 'watch' && <Spark notes={box.step.notes} />}
        </>
      )
    default:
      return (
        <>
          <span className={styles.head}><Glyph state={n.state} /><span className={styles.eyebrow}>{stageName(n.stage)}</span>
            <time className={styles.time}>{formatTime(n.t0)}</time></span>
          <span className={styles.title}>{box.kind === 'plan' ? n.label : (said ?? n.label)}</span>
          {n.detail && <span className={styles.detail}>{box.kind === 'input' && said ? n.label : n.detail}</span>}
        </>
      )
  }
}

/** The label a particle carries along a link: what the step it leaves hands on. */
function carried(from: Box | undefined, to: Box | undefined): string | undefined {
  if (to?.kind === 'agent') return handOff(to.node)
  if (from === undefined || from.kind === 'agent' || to?.kind === 'leaf') return undefined
  return handOff(from.node, from.branch)
}

function spawn(layer: HTMLElement, d: string, label: string | undefined, tone: string) {
  const path = `path("${d}")`
  const items = [Object.assign(document.createElement('span'), { className: styles.particle })]
  if (label) items.push(Object.assign(document.createElement('span'), { className: styles.carry, textContent: label }))
  for (const el of items) {
    el.dataset.tone = tone
    el.style.setProperty('offset-path', path)
    layer.append(el)
    const run = el.animate(
      [{ offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { offsetDistance: '100%', opacity: 0 }],
      { duration: PARTICLE_MS, easing: 'cubic-bezier(.65, 0, .35, 1)' },
    )
    run.onfinish = () => el.remove()
    run.oncancel = () => el.remove()
  }
}

/** Sends data along the links as steps land: into each new step from the one before it, and out of each input as it is read. */
function useParticles(layer: RefObject<HTMLDivElement | null>, nodes: MindNodes, layout: Layout) {
  const known = useRef<Map<string, MindState>>(undefined)
  useEffect(() => {
    const before = known.current
    known.current = new Map([...nodes.values()].map((n) => [n.id, n.state]))
    const el = layer.current
    if (before === undefined || !el || reducedMotion() || !motionPath()) return
    const boxes = new Map(layout.boxes.map((b) => [b.id, b]))
    const into = new Map(layout.links.map((l) => [l.to, l]))
    const outOf = new Map(layout.links.map((l) => [l.from, l]))
    for (const node of nodes.values()) {
      if (el.childElementCount >= MAX_PARTICLES * 2) return
      const was = before.get(node.id)
      const boxId = layout.boxOf.get(node.id)
      if (boxId === undefined) continue
      if (was === undefined) {
        if (layout.compact && node.stage === 'order') continue
        const link = into.get(boxId)
        if (!link) continue
        const label = node.stage === 'watch' ? handOff(node) : carried(boxes.get(link.from), boxes.get(link.to))
        spawn(el, link.d, label, node.state)
      } else if (was !== node.state && (INPUTS as readonly string[]).includes(node.stage ?? '')) {
        const link = outOf.get(node.id)
        if (link) spawn(el, link.d, handOff(node), node.state)
      }
    }
  }, [layer, nodes, layout])
}

type CanvasProps = {
  layout: Layout
  nodes: MindNodes
  selected?: string
  onSelect: (id: string) => void
  revealed: ReadonlySet<string>
  fill: 'contain' | 'width' | 'height'
  /** The agent shown, or all of them; a change fits the view again. */
  focus: string
  /** The step that changed last: marked, and followed until the person moves the view. */
  latest?: string
}

function Canvas({ layout, nodes, selected, onSelect, revealed, fill, focus, latest }: CanvasProps) {
  const layer = useRef<HTMLDivElement>(null)
  const size = useMemo(() => ({ width: layout.width, height: layout.height }), [layout.width, layout.height])
  const { frame, world, handlers, fit, zoom, reveal } = useViewport(size, fill, focus)
  const boxes = useMemo(() => new Map(layout.boxes.map((b) => [b.id, b])), [layout])
  useParticles(layer, nodes, layout)

  const latestBox = latest === undefined ? undefined : layout.boxOf.get(latest)
  const following = latestBox === undefined ? undefined : boxes.get(latestBox)
  useEffect(() => {
    if (following) reveal(following, true)
  }, [following, reveal])

  return (
    <div className={styles.canvas}>
      <div
        ref={frame}
        className={styles.frame}
        tabIndex={0}
        role="group"
        aria-label="The agents' thinking as a tree. Drag or use the arrow keys to move, plus and minus to zoom, 0 to fit."
        {...handlers}
      >
        <div ref={world} className={styles.world} style={{ width: layout.width, height: layout.height }}>
          <svg className={styles.links} width={layout.width} height={layout.height} aria-hidden="true">
            <defs>
              <linearGradient id="mind-aurora" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={layout.width} y2={layout.height}>
                <stop offset="0" className={styles.stopA} />
                <stop offset="1" className={styles.stopB} />
              </linearGradient>
            </defs>
            {layout.links.map((link) => {
              const state = boxes.get(link.to)?.node.state
              return (
                <g key={link.id} data-state={state}>
                  <path className={styles.link} d={link.d} pathLength={1} />
                  {state === 'running' && <path className={styles.flow} d={link.d} />}
                </g>
              )
            })}
          </svg>
          {layout.links.map((link) => link.label && (
            <span key={`label-${link.id}`} className={styles.linkLabel} style={{ transform: `translate(${link.lx}px, ${link.ly}px)` }}>
              {link.label}
            </span>
          ))}
          {layout.boxes.map((box) => (
            <button
              key={box.id}
              type="button"
              data-id={box.id}
              className={styles.box}
              data-kind={box.kind}
              data-compact={layout.compact || undefined}
              data-state={box.node.state}
              data-stage={box.step?.stage ?? box.node.stage}
              data-latest={box.id === latestBox || undefined}
              aria-pressed={selected === box.id}
              aria-label={describe(box)}
              style={{
                transform: `translate(${box.x}px, ${box.y}px)`,
                width: box.w,
                height: box.h,
                '--delay': revealed.has(box.node.id) ? `${box.depth * REVEAL_STEP_MS}ms` : '0ms',
              } as CSSProperties}
              onClick={() => onSelect(box.id)}
              onFocus={() => reveal(box)}
            >
              <BoxBody box={box} compact={layout.compact} />
            </button>
          ))}
          <div ref={layer} className={styles.particles} aria-hidden="true" />
        </div>
      </div>
      <div className={styles.controls}>
        <Button variant="ghost" size={28} aria-label="Zoom out" onClick={() => zoom(0.8)}><Minus {...ICON} /></Button>
        <Button variant="ghost" size={28} aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus {...ICON} /></Button>
        <Button variant="ghost" size={28} aria-label="Fit the tree" onClick={fit}><Maximize {...ICON} /></Button>
      </div>
      <ul className={styles.legend} aria-label="Legend">
        {(['running', 'done', 'failed', 'skipped'] as const).map((state) => (
          <li key={state}><Glyph state={state} />{STATE_TEXT[state]}</li>
        ))}
      </ul>
    </div>
  )
}

function Story({ parts }: { parts: string[] }) {
  if (parts.length === 0) return null
  return (
    <ol className={styles.story} aria-label="How the data was turned into orders">
      {parts.map((part, i) => (
        <li key={`${i}-${part}`} data-latest={i === parts.length - 1 || undefined}>{part}</li>
      ))}
    </ol>
  )
}

function Status({ tree, live, behindSince }: { tree: MindTree; live: boolean; behindSince?: number }) {
  if (behindSince !== undefined) {
    return <p className={styles.behind} role="status">Not updated since {formatTime(behindSince)}; trying again every 3 s.</p>
  }
  const last = Math.max(tree.plan?.t ?? 0, ...tree.agents.flatMap((b) => [b.node.t, ...b.steps.map((s) => s.node.t), ...b.orders.map((o) => o.t)]))
  return (
    <p className={styles.status} data-live={live || undefined}>
      {live ? 'Live' : 'Recorded'}<span>last step {formatTime(last)}</span>
    </p>
  )
}

function Empty({ live }: { live: boolean }) {
  return (
    <div className={styles.empty} data-live={live || undefined}>
      <span className={styles.beacon} aria-hidden="true" />
      <p>{live ? 'The agents start at 09:03; their thinking appears here live.' : 'The agents wrote no thinking for this session.'}</p>
    </div>
  )
}

type Props = {
  /** The IST session to show; today's is followed live. */
  session: string
  /** A smaller frame without the story line, for embedding in the cockpit. */
  compact?: boolean
}

/** The agents' session as a live tree. Every node and number comes from a step core wrote (platform contract section 11). */
export function AgentMind({ session, compact = false }: Props) {
  const [today] = useState(() => istToday(Date.now()))
  const live = session >= today
  const [replays, setReplays] = useState(0)
  const feed = useMind(session, live, replays)
  const phase = useValue(sessionPhase)?.phase
  // A day is replayed once it is over: an earlier session, or today after the close.
  const replayable = !compact && (!live || phase === 'closed' || phase === 'holiday')
  const tree = useMemo(() => buildTree(feed.nodes), [feed.nodes])
  const narrow = useNarrow()
  const [chosen, setChosen] = useState<string>()
  const [selected, setSelected] = useState<string>()

  // A phone opens on the main agent once it has started, until the person picks a view.
  const focus = chosen ?? (narrow && !compact ? MAIN_AGENT : ALL)
  const branch = tree.agents.find((b) => b.node.agent === focus)
  const layout = useMemo(() => layoutMind(tree, branch?.node.agent ?? undefined, narrow), [tree, branch, narrow])
  const latest = useMemo(() => [...feed.nodes.values()].reduce<MindNode | undefined>((last, n) => (last === undefined || n.t >= last.t ? n : last), undefined)?.id, [feed.nodes])
  const selectedBox = layout.boxes.find((b) => b.id === selected)

  const close = () => {
    const id = selected
    setSelected(undefined)
    document.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? '')}"]`)?.focus()
  }
  const closeOnEscape = useEffectEvent(close)

  useEffect(() => {
    if (selected === undefined) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeOnEscape()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  if (feed.failed) return <ErrorState message="Could not load the agents' thinking." onRetry={feed.retry} />
  if (!feed.loaded) return <Skeleton rows={6} />
  if (tree.plan === undefined) return <Empty live={live} />

  const options = [{ value: ALL, label: 'All agents' }, ...tree.agents.map((b) => ({ value: b.node.agent ?? b.node.id, label: b.node.label ?? 'Agent' }))]
  return (
    <section className={styles.mind} aria-label="Agent Mind" data-compact={compact || undefined}>
      <div className={styles.bar}>
        <div className={styles.focus}>
          <Segmented label="Show" options={options} value={focus} onChange={(value) => { setChosen(value); setSelected(undefined) }} />
        </div>
        <div className={styles.tools}>
          {replayable && (
            <Button variant="secondary" size={28} onClick={() => setReplays((n) => n + 1)}>
              <RotateCcw {...ICON} />Replay the day
            </Button>
          )}
          <Status tree={tree} live={live} behindSince={feed.behindSince} />
        </div>
      </div>
      {!compact && <Story parts={story(tree, branch)} />}
      <div className={styles.stage} data-panel={selectedBox ? 'open' : undefined}>
        <Canvas
          layout={layout}
          nodes={feed.nodes}
          selected={selected}
          onSelect={(id) => setSelected((s) => (s === id ? undefined : id))}
          revealed={feed.initial}
          fill={branch ? 'width' : narrow ? 'height' : 'contain'}
          focus={branch ? focus : ALL}
          latest={latest}
        />
        {selectedBox && (
          <NodeDetail
            box={selectedBox}
            tree={tree}
            onClose={close}
            onFocus={selectedBox.kind === 'agent' && !branch ? () => { setChosen(selectedBox.node.agent ?? ALL); setSelected(undefined) } : undefined}
          />
        )}
      </div>
    </section>
  )
}
