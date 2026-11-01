// UI-SPEC 7.16 Products: each product's real pieces playing a recorded example (D-41). On a wide screen the
// scene is pinned and the scroll scrubs it like a video; on a phone each scene plays once as it comes into view;
// with reduced motion each shows its final frame.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Chip } from '../components/Chip.tsx'
import { reducedMotion, useSeen } from '../components/motion.ts'
import { Polar } from '../components/Polar.tsx'
import { StationLog } from '../components/StationLog.tsx'
import type { Log } from '../data/steps.ts'
import type { CreditCosts } from '../data/contract.ts'
import { formatBps, formatCreditRange, formatCredits, formatMoney, formatMoneyChange, formatQty, formatShare, MISSING } from '../format.ts'
import { PREDICTIONS, RESEARCH, STRATEGY, TRADE_CHECK } from './examples.ts'
import styles from './Scenes.module.css'

const PLAY_MS = 3200
const STEPS = 40
// The scroll each pinned scene takes; short enough that every screen of scrolling shows a scene well under way.
const SCENE_VH = 60

/** 0 to 1 within [from, to] of `t`. */
const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
const typed = (text: string, k: number) => text.slice(0, Math.round(text.length * k))

function Line({ values, k, label, className = styles.line }: { values: number[]; k: number; label: string; className?: string }) {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 600},${112 - ((v - low) / (high - low || 1)) * 104}`).join(' ')
  return (
    <svg viewBox="0 0 600 120" preserveAspectRatio="none" className={className} role="img" aria-label={label}>
      <polyline points={points} pathLength={1} style={{ strokeDashoffset: 1 - k }} />
    </svg>
  )
}

function TradeCheckStage({ t }: { t: number }) {
  const dropped = span(t, 0.05, 0.25)
  const tiles = span(t, 0.3, 0.6)
  return (
    <div className={styles.stack}>
      <div className={styles.drop} data-done={dropped === 1 || undefined}>
        <span className={styles.file} style={{ opacity: dropped, transform: `translateY(${(1 - dropped) * -16}px)` }}>{TRADE_CHECK.file}</span>
        <span className={styles.caption}>{dropped === 1 ? TRADE_CHECK.coverage : 'Drop your tradebook CSV here'}</span>
      </div>
      <dl className={styles.tiles} style={{ opacity: tiles > 0 ? 1 : 0 }}>
        <div><dt>Profit before charges</dt><dd data-sign={1}>{formatMoneyChange(Math.round(TRADE_CHECK.grossPnl * tiles))}</dd></div>
        <div><dt>Charges</dt><dd>{formatMoney(Math.round(TRADE_CHECK.charges * tiles))}</dd></div>
        <div><dt>Net P&amp;L</dt><dd data-sign={tiles === 1 ? -1 : 0}>{tiles === 1 ? formatMoneyChange(TRADE_CHECK.netPnl) : MISSING}</dd></div>
        <div><dt>Win rate</dt><dd>{formatShare(TRADE_CHECK.winRate * tiles)}</dd></div>
      </dl>
      <ul className={styles.findings}>
        {TRADE_CHECK.findings.map((f, i) => (
          <li key={f.text} data-shown={t >= 0.62 + i * 0.09 || undefined}>
            <Chip tone={f.tone}>{f.tone === 'warn' ? 'Warning' : 'Info'}</Chip>
            <span>{f.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function StrategyStage({ t }: { t: number }) {
  const first = span(t, 0, 0.2)
  const second = span(t, 0.36, 0.52)
  const curve = span(t, 0.62, 0.95)
  return (
    <div className={styles.stack}>
      <div className={styles.box}><span className={styles.boxLabel}>Describe your idea</span>{typed(STRATEGY.refusedIdea, first)}<span className={styles.caret} /></div>
      <p className={styles.refused} data-shown={t >= 0.24 || undefined}>{STRATEGY.refusal}</p>
      <div className={styles.box} data-shown={t >= 0.34 || undefined}><span className={styles.boxLabel}>Describe your idea</span>{typed(STRATEGY.idea, second)}</div>
      <code className={styles.rule} data-shown={t >= 0.55 || undefined}>{STRATEGY.entry}</code>
      <div className={styles.verdict} data-shown={t >= 0.6 || undefined}>
        <p className={styles.verdictLine}>{STRATEGY.verdict}</p>
        <p className={styles.caption}>{formatBps(STRATEGY.netBps)} a trade after charges, over {formatQty(STRATEGY.trades)} trades from 2016 to 2026.</p>
        <Line values={STRATEGY.equity} k={curve} label="The rule's account falling over ten years" />
      </div>
    </div>
  )
}

/** The example's steps played on the scroll: each opens at its share of the scene and closes at the next one's. */
function replayedLog(k: number): { log: Log; at: number } {
  const ms = k * 6_000
  const steps = RESEARCH.steps
    .map((s, i) => ({ s, start: i * 1_200, end: (i + 1) * 1_200 }))
    .filter(({ start }) => ms >= start)
    .map(({ s, start, end }) => ({ id: s.id, label: s.label, detail: ms >= end ? s.detail : undefined, state: ms >= end ? ('done' as const) : ('running' as const), startedT: start, endedT: ms >= end ? end : undefined }))
  const checks = ms >= RESEARCH.steps.length * 1_200 ? [RESEARCH.check] : []
  return { log: { startedT: 0, steps, checks }, at: ms }
}

function ResearchStage({ t }: { t: number }) {
  const asked = span(t, 0, 0.15)
  const working = span(t, 0.15, 0.55)
  const chart = span(t, 0.6, 0.95)
  const replay = replayedLog(working)
  return (
    <div className={styles.stack}>
      <div className={styles.box}><span className={styles.boxLabel}>Your question</span>{typed(RESEARCH.question, asked)}<span className={styles.caret} /></div>
      {t >= 0.15 && <StationLog log={replay.log} at={replay.at} outcome={t >= 0.58 ? 'found' : undefined} waiting="Studying the data" />}
      <article className={styles.answer} data-shown={t >= 0.6 || undefined}>
        {/* Shown whole, so no frame of the scroll ever cuts the answer mid-sentence. */}
        <p>{RESEARCH.answer}</p>
        <Line values={RESEARCH.close} k={chart} label="RELIANCE close, 2026" className={`${styles.line} ${styles.spark}`} />
        <p className={styles.caption}>{RESEARCH.source}</p>
        <span className={styles.checked} data-shown={t >= 0.9 || undefined}><Chip tone="aurora">Every figure checked</Chip></span>
      </article>
    </div>
  )
}

function PredictionList({ title, line, rows, t }: { title: string; line: string; rows: typeof PREDICTIONS.leaders; t: number }) {
  return (
    <div className={styles.list}>
      <h4 className={styles.listTitle}>{title}</h4>
      <p className={styles.caption}>{line}</p>
      <ol className={styles.rows}>
        {rows.map((row, i) => {
          const k = span(t, 0.1 + i * 0.1, 0.4 + i * 0.1)
          return (
            <li key={i} data-shown={k > 0 || undefined}>
              <span className={styles.rank}>{i + 1}</span>
              <span className={styles.masked} aria-label="Symbol for members" />
              <span className={styles.sector}>{row.sector}</span>
              <span className={styles.chance}>{formatShare(row.chance * k)}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function PredictionsStage({ t }: { t: number }) {
  return (
    <div className={styles.lists} role="group" aria-label="Example predictions">
      <PredictionList title="Likely leaders" line="may do better than the market today" rows={PREDICTIONS.leaders} t={t} />
      <PredictionList title="Likely laggards" line="may do worse than the market today" rows={PREDICTIONS.laggards} t={t} />
      <p className={`${styles.caption} ${styles.wide}`}>Each pick's chance to beat the 500 most traded stocks today. Symbols are for members.</p>
    </div>
  )
}

function AgentStage() {
  return (
    <div className={styles.soon}>
      <Polar state="idle" size={88} />
      <div>
        <p className={styles.soonTitle}>AI trading agent</p>
        <p className={styles.caption}>The agent is being tested on paper money and opens once it has a verified track record.</p>
      </div>
    </div>
  )
}

/** A product's price line, from the engine's costs (contract sections 9 and 10); without them only `unpriced`, if any. */
type Product = { id: string; name: string; title: string; line: string; cost: (c: CreditCosts) => string; unpriced?: string; Stage: (props: { t: number }) => ReactNode }

const costLine = (product: Product, costs: CreditCosts | undefined) => (costs ? product.cost(costs) : product.unpriced)

const PRODUCTS: Product[] = [
  {
    id: 'trade-check',
    name: 'Trade check',
    title: 'Drop your tradebook. See what charges took.',
    line: 'Your real P&L after every charge, and the habits that cost you. The file is read in memory and never stored.',
    cost: (c) => `Your first check is free, then ${formatCredits(c.tradeCheck)}`,
    Stage: TradeCheckStage,
  },
  {
    id: 'strategy-builder',
    name: 'Strategy Builder',
    title: 'Test an idea on ten years of NSE.',
    line: 'Describe it in plain English. It becomes a rule, tested with every charge and through every market fall of 10% or more. An idea that peeks at the future is refused, and one that loses money is called what it is.',
    cost: (c) => `A draft usually costs ${formatCreditRange(c.draft)}; a backtest ${formatCredits(c.backtest)}`,
    Stage: StrategyStage,
  },
  {
    id: 'research-desk',
    name: 'Research Desk',
    title: 'Ask about any NSE stock. Get only checked figures.',
    line: 'Every number in an answer is traced to NSE data. When a figure cannot be checked, the desk says so instead of guessing.',
    cost: (c) => `Usually ${formatCreditRange(c.ask)} a question`,
    unpriced: 'Priced by effort',
    Stage: ResearchStage,
  },
  {
    id: 'predictions',
    name: 'Predictions',
    title: 'Likely leaders and laggards, every morning.',
    line: 'Before the open, our models rank the 500 most traded stocks by their chance to beat the market today. AI predictions, not advice, with every losing day kept in the record.',
    cost: () => 'The top 5 of each list free; every pick with Pro',
    Stage: PredictionsStage,
  },
  {
    id: 'agent',
    name: 'Agent',
    title: 'A trading agent, tested on paper first.',
    line: 'It trades our predictions on paper money every day, and opens to members once it has a verified track record.',
    cost: () => 'Coming soon',
    Stage: AgentStage,
  },
]

const wide = matchMedia('(min-width: 1024px)')
const subscribeWide = (listener: () => void) => {
  wide.addEventListener('change', listener)
  return () => wide.removeEventListener('change', listener)
}

function Stage({ product, t }: { product: Product; t: number }) {
  return (
    <div className={styles.stage}>
      <div className={styles.stageHead}>
        <span className={styles.stageName}>{product.name}</span>
        <Chip tone="muted">Example</Chip>
      </div>
      <product.Stage t={t} />
    </div>
  )
}

/** Wide screens: one pinned scene; the scroll through its height picks the product and scrubs it. */
function Pinned({ costs }: { costs?: CreditCosts }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ index: 0, t: 0 })

  useEffect(() => {
    let frame = 0
    function measure() {
      const box = ref.current!.getBoundingClientRect()
      const travel = box.height - innerHeight
      const p = Math.min(0.9999, Math.max(0, -box.top / travel))
      const index = Math.floor(p * PRODUCTS.length)
      // Each scene plays over the first 80% of its stretch and holds its last frame for the rest.
      const t = Math.round(span(p * PRODUCTS.length - index, 0, 0.8) * STEPS) / STEPS
      setAt((old) => (old.index === index && old.t === t ? old : { index, t }))
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onScroll)
    return () => {
      removeEventListener('scroll', onScroll)
      removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  function jump(index: number) {
    const box = ref.current!.getBoundingClientRect()
    const travel = box.height - innerHeight
    scrollTo({ top: scrollY + box.top + (travel * (index + 0.8)) / PRODUCTS.length, behavior: 'smooth' })
  }

  const product = PRODUCTS[at.index]
  const cost = costLine(product, costs)
  return (
    <div ref={ref} className={styles.pinned} style={{ height: `${PRODUCTS.length * SCENE_VH + 100}vh` }}>
      <div className={styles.sticky}>
        <div className={styles.copy}>
          <ol className={styles.rail} aria-label="Products">
            {PRODUCTS.map((p, i) => (
              <li key={p.id}>
                <button type="button" className={styles.stop} aria-current={i === at.index || undefined} onClick={() => jump(i)}>
                  {p.name}
                </button>
              </li>
            ))}
          </ol>
          <div key={product.id} className={styles.detail}>
            <h3 className={styles.title}>{product.title}</h3>
            <p className={styles.text}>{product.line}</p>
            {cost && <p className={styles.cost}>{cost}</p>}
          </div>
        </div>
        <Stage product={product} t={at.t} />
      </div>
    </div>
  )
}

/** Narrow screens and reduced motion: the scenes stack, each playing once when it comes into view. */
function Stacked({ still, costs }: { still: boolean; costs?: CreditCosts }) {
  return (
    <div className={styles.stacked}>
      {PRODUCTS.map((product) => <StackedScene key={product.id} product={product} still={still} costs={costs} />)}
    </div>
  )
}

function StackedScene({ product, still, costs }: { product: Product; still: boolean; costs?: CreditCosts }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useSeen(ref, 0.3)
  const [t, setT] = useState(still ? 1 : 0)

  useEffect(() => {
    if (!seen || still) return
    let frame = 0
    const begin = performance.now()
    const step = (now: number) => {
      const k = Math.min(1, (now - begin) / PLAY_MS)
      setT(Math.round(k * STEPS) / STEPS)
      if (k < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [seen, still])

  const cost = costLine(product, costs)
  return (
    <div ref={ref} className={styles.scene}>
      <div className={styles.detail}>
        <p className={styles.stageName}>{product.name}</p>
        <h3 className={styles.title}>{product.title}</h3>
        <p className={styles.text}>{product.line}</p>
        {cost && <p className={styles.cost}>{cost}</p>}
      </div>
      <Stage product={product} t={t} />
    </div>
  )
}

export function Scenes({ costs }: { costs?: CreditCosts }) {
  const isWide = useSyncExternalStore(subscribeWide, () => wide.matches)
  const still = reducedMotion()
  return isWide && !still ? <Pinned costs={costs} /> : <Stacked still={still} costs={costs} />
}
