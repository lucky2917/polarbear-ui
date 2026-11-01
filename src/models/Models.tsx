// Inside PolarBear: the whole system end to end, from the exchange's data to what you use, with the
// engine's live timings on its stages; where each part runs; the safeguards; one stock run through the
// analysis; today's Morning Edge; and the evidence behind each model we built.

import { useEffect, useState } from 'react'
import { ErrorState } from '../components/ErrorState.tsx'
import type { EdgeDay } from '../data/contract.ts'
import { alerts, edge as liveEdge, edgeScore, feeds, useAll, useNow, useTopics, useValue } from '../data/live.ts'
import { fetchEdge } from '../data/models.ts'
import { formatBps, formatQty, MISSING } from '../format.ts'
import { ShadowHeader } from '../predictions/Predictions.tsx'
import { STATUS_CHIP } from '../predictions/describe.ts'
import { EdgeLadder } from './EdgeLadder.tsx'
import { MODEL_CARDS, RUNS_ON, SAFEGUARDS } from './facts.ts'
import { PipelineDiagram, PipelineList, type EdgeSpec, type NodeSpec } from './Pipeline.tsx'
import { activity, formatBound, formatRate, usePipeline, type Reading } from './pipeline.ts'
import { runAnalysis, Think, type Run } from './Think.tsx'
import table from '../components/Table.module.css'
import styles from './Models.module.css'

const TOPICS = ['edge', 'alerts', 'edge_score', 'feeds']
const ALERT_BURST_MS = 4_000
const FALLBACK_SYMBOL = 'RELIANCE'

export type Live = {
  reading?: Reading
  market?: { source: string; msgsPerSec: number }
  edge: EdgeDay | null
  netBps?: number
  filings: number
  risks: number
  alertBurst: boolean
  running: boolean
  lastRun?: { symbol: string; ms: number }
}

/** PolarBear end to end: one row per flow, from the sources on the left to the products on the right. */
export function architecture(live: Live): { nodes: NodeSpec[]; edges: EdgeSpec[] } {
  const p = live.reading?.pipeline
  const call = live.edge?.call
  const market = activity(live.reading?.inputsPerSec)
  const orders = activity(live.reading?.ordersPerSec)
  const thinking = live.running ? 1 : 0
  const burst = live.alertBurst ? 0.6 : 0
  const lag = p && p.feedLag.count > 0 ? ` · lag p99 ${formatBound(p.feedLag.p99Ns)}` : ''
  const nodes: NodeSpec[] = [
    { id: 'feed', x: 110, y: 70, title: 'Live prices', sub: live.market ? (live.market.source === 'sim' ? 'Simulated feed' : 'Angel One') : MISSING, metric: `${formatRate(live.market?.msgsPerSec, 'msg')}${lag}` },
    { id: 'hot', x: 355, y: 70, title: 'Engine', sub: `This Mac · ${formatRate(live.reading?.inputsPerSec, 'input')}`, metric: `p99 ${formatBound(p?.tick.p99Ns)} a tick` },
    { id: 'bars', x: 600, y: 70, title: 'Quotes and candles', sub: '1-minute to daily bars', metric: p ? `${formatQty(p.tick.count)} ticks so far` : MISSING },
    { id: 'clients', x: 1090, y: 70, title: 'Your screen', sub: p ? `${formatQty(p.clients)} connected` : MISSING, metric: `flush p99 ${formatBound(p?.flush.p99Ns)}` },
    { id: 'intraday', x: 600, y: 175, title: '5-minute inputs', sub: '31 a stock, from the bars' },
    { id: 'shock', x: 845, y: 175, title: 'Big-move model', sub: 'Ours · LightGBM', model: true, busy: live.running },
    { id: 'alertsOut', x: 1090, y: 175, title: 'Live alerts', sub: 'Risk and filings, today', metric: `${live.filings} filings · ${live.risks} risk`, busy: live.alertBurst },
    { id: 'filings', x: 110, y: 280, title: 'NSE filings', sub: 'As they are published' },
    { id: 'scanner', x: 845, y: 280, title: 'Filing scanner', sub: 'Ours · flags material filings', model: true, busy: live.alertBurst },
    { id: 'nse', x: 110, y: 385, title: 'NSE evening files', sub: 'Prices, delivery, F&O' },
    { id: 'store', x: 355, y: 385, title: 'Point-in-time store', sub: 'Each row stamped when public', metric: 'Nightly · since 2016' },
    { id: 'edgeIn', x: 600, y: 385, title: '63 inputs a stock', sub: call ? `Data through ${call.dataThrough}` : 'From the evening before' },
    { id: 'edgeModel', x: 845, y: 385, title: 'Morning Edge', sub: 'Ours · 3 LightGBM models', metric: call?.model ?? '08:50 each trading day', model: true },
    {
      id: 'edgeOut', x: 1090, y: 385, title: 'Leaders and laggards', busy: live.netBps !== undefined,
      sub: live.edge ? `${STATUS_CHIP[live.edge.status].label}, ${live.edge.session}` : MISSING,
      metric: live.netBps !== undefined ? `live net ${formatBps(live.netBps)}` : 'live score in session',
    },
    { id: 'preopen', x: 110, y: 490, title: 'NSE pre-open', sub: 'Opening prices at 09:06' },
    { id: 'checks', x: 600, y: 490, title: 'Pre-trade checks', sub: 'Fresh data, sane prices, bans' },
    { id: 'gates', x: 845, y: 490, title: 'Risk gates', sub: 'Fixed: 10% stock, 30% sector', metric: '1.5% daily loss stop', model: true },
    { id: 'agent', x: 1090, y: 490, title: 'Trading agent', sub: '12 buys + 12 sells, paper', metric: 'Orders 09:03 to 09:14' },
    { id: 'context', x: 110, y: 595, title: 'Market context', sub: 'Flows, deals, bans, world' },
    { id: 'tools', x: 600, y: 595, title: '16 data tools', sub: 'Prices, flows, deals and more' },
    { id: 'brain', x: 845, y: 595, title: 'Research brain', sub: 'Rented GPU · only our tools', metric: 'Every figure checked', model: true },
    { id: 'desk', x: 1090, y: 595, title: 'Research Desk', sub: 'Answers in plain English' },
    { id: 'you', x: 110, y: 700, title: 'Your idea or question', sub: 'In plain English' },
    { id: 'backtester', x: 845, y: 700, title: 'Backtester', sub: 'Ours · 10 years, every charge', model: true },
    { id: 'builder', x: 1090, y: 700, title: 'Strategy Builder', sub: 'Rule, verdict, crash tests' },
    { id: 'orders', x: 110, y: 805, title: 'Paper orders', sub: 'From you and the agent' },
    { id: 'match', x: 355, y: 805, title: 'Paper venue', sub: 'Order book, Indian charges', metric: `p99 ${formatBound(p?.order.p99Ns)}` },
    { id: 'ledger', x: 600, y: 805, title: 'Postgres ledger', sub: 'Batched every 200 ms', metric: `write p99 ${formatBound(p?.ledger.p99Ns)}` },
  ]
  const edges: EdgeSpec[] = [
    { from: 'feed', to: 'hot', activity: market },
    { from: 'hot', to: 'bars', activity: market },
    { from: 'bars', to: 'clients', activity: market },
    { from: 'bars', to: 'intraday', activity: thinking },
    { from: 'intraday', to: 'shock', activity: thinking },
    { from: 'shock', to: 'alertsOut', activity: live.alertBurst ? 0.3 : 0 },
    { from: 'filings', to: 'scanner', activity: burst },
    { from: 'scanner', to: 'alertsOut', activity: burst },
    { from: 'nse', to: 'store', activity: 0 },
    { from: 'context', to: 'store', activity: 0 },
    { from: 'store', to: 'edgeIn', activity: 0 },
    { from: 'edgeIn', to: 'edgeModel', activity: 0 },
    { from: 'edgeModel', to: 'edgeOut', activity: live.netBps !== undefined ? 0.1 : 0 },
    { from: 'preopen', to: 'checks', activity: 0 },
    { from: 'edgeModel', to: 'checks', activity: 0 },
    { from: 'checks', to: 'gates', activity: 0 },
    { from: 'gates', to: 'agent', activity: 0 },
    { from: 'store', to: 'tools', activity: 0 },
    { from: 'tools', to: 'brain', activity: 0 },
    { from: 'brain', to: 'desk', activity: 0 },
    { from: 'you', to: 'brain', activity: 0 },
    { from: 'brain', to: 'backtester', activity: 0 },
    { from: 'backtester', to: 'builder', activity: 0 },
    { from: 'orders', to: 'match', activity: orders },
    { from: 'match', to: 'ledger', activity: orders },
  ]
  return { nodes, edges }
}

export function Models() {
  useTopics(TOPICS)
  const { reading, failed } = usePipeline()
  const streamedEdge = useValue(liveEdge)
  const score = useValue(edgeScore)
  const todaysAlerts = useValue(alerts)
  const sources = useAll(feeds)
  const now = useNow()
  const [latestEdge, setLatestEdge] = useState<EdgeDay | null>(null)
  const [symbol, setSymbol] = useState<string>()
  const [run, setRun] = useState<Run>()
  const [requested, setRequested] = useState<string>()
  const [seenAlerts, setSeenAlerts] = useState(todaysAlerts.length)
  const [burstUntil, setBurstUntil] = useState(0)

  // The stream carries today's lists only; before the first one of the day, the latest is shown.
  useEffect(() => {
    let alive = true
    fetchEdge(null).then((e) => alive && setLatestEdge(e)).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  if (todaysAlerts.length !== seenAlerts) {
    setSeenAlerts(todaysAlerts.length)
    if (todaysAlerts.length > seenAlerts) setBurstUntil(now + ALERT_BURST_MS)
  }

  const edge = streamedEdge ?? latestEdge
  const chosen = symbol ?? edge?.call?.buy[0]?.symbol ?? FALLBACK_SYMBOL

  useEffect(() => {
    if (!requested) return
    let alive = true
    runAnalysis(requested).then((r) => {
      if (!alive) return
      setRun(r)
      setRequested(undefined)
    })
    return () => {
      alive = false
    }
  }, [requested])

  const market = sources.find((f) => f.source === 'angelone' || f.source === 'sim')
  const core = reading?.pipeline.core
  const live: Live = {
    reading,
    market,
    edge,
    netBps: score?.netBps,
    filings: todaysAlerts.filter((a) => a.kind === 'filing').length,
    risks: todaysAlerts.filter((a) => a.kind === 'risk').length,
    alertBurst: now < burstUntil,
    running: requested !== undefined || (core?.running ?? false),
    lastRun: core?.last,
  }
  const { nodes, edges } = architecture(live)

  return (
    <div className={styles.page}>
      <ShadowHeader title="Inside our models" mock={false} />

      <section className={styles.section} aria-labelledby="flow">
        <header className={styles.sectionHead}>
          <h2 id="flow">How PolarBear works, end to end</h2>
          <p className={styles.caption}>
            One row per flow, from the sources on the left to what you use on the right. The engine figures are measured now; dots move only where data is moving.
          </p>
        </header>
        {failed && !reading ? (
          <ErrorState message="Could not read the engine's timings." onRetry={() => location.reload()} />
        ) : (
          <>
            <div className={styles.wide}><PipelineDiagram nodes={nodes} edges={edges} /></div>
            <div className={styles.narrow}><PipelineList nodes={nodes} /></div>
          </>
        )}
      </section>

      <section className={styles.section} aria-labelledby="where">
        <header className={styles.sectionHead}>
          <h2 id="where">Where each part runs</h2>
          <p className={styles.caption}>Everything runs on this Mac except the research brain, which runs on a rented GPU server reached over a private tunnel.</p>
        </header>
        <div className={styles.tableWrap}>
          <table className={table.table} aria-label="Where each part runs">
            <thead>
              <tr>
                <th>Part</th>
                <th>Runs on</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {RUNS_ON.map((r) => (
                <tr key={r.part}>
                  <td>{r.part}</td>
                  <td>{r.where}</td>
                  <td>{r.when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="safety">
        <header className={styles.sectionHead}>
          <h2 id="safety">Safety and proof</h2>
          <p className={styles.caption}>What stands between a model and your money, and what keeps the record honest.</p>
        </header>
        <ul className={styles.safeguards} aria-label="Safeguards">
          {SAFEGUARDS.map((g) => (
            <li key={g.name} className={styles.safeguard}>
              <span className={styles.safeguardName}>{g.name}</span>
              <span>{g.what}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="think">
        <header className={styles.sectionHead}>
          <h2 id="think">Watch it think</h2>
          <p className={styles.caption}>One stock through core's analysis: what it reads, what it forecasts, and why. Ranges and risk only; our models state no direction for the next hour.</p>
        </header>
        <Think
          key={chosen}
          symbol={chosen}
          onSymbol={(next) => {
            setSymbol(next)
            setRequested(next)
          }}
          run={run}
          running={live.running}
          onRun={() => setRequested(chosen)}
          coreMs={core?.last?.ms}
        />
      </section>

      <section className={styles.section} aria-labelledby="edge">
        <header className={styles.sectionHead}>
          <h2 id="edge">Morning Edge, ranked</h2>
          <p className={styles.caption}>
            {score?.netBps !== undefined ? `Live score now: ${formatBps(score.netBps)} a trade after costs, from live prices since the open.` : 'The live score appears once the market opens.'}
          </p>
        </header>
        <EdgeLadder edge={edge} />
      </section>

      <section className={styles.section} aria-labelledby="cards">
        <header className={styles.sectionHead}>
          <h2 id="cards">The models and their evidence</h2>
          <p className={styles.caption}>Only what we built. Every figure was measured on data the model or rule never saw.</p>
        </header>
        <div className={styles.cards}>
          {MODEL_CARDS.map((card) => (
            <article key={card.name} className={styles.card}>
              <h3 className={styles.cardTitle}>{card.name}</h3>
              <p>{card.does}</p>
              <dl className={styles.cardFacts}>
                <dt>Built</dt>
                <dd>{card.built}</dd>
                <dt>Trained</dt>
                <dd>{card.trained}</dd>
              </dl>
              <ul className={styles.evidence}>
                {card.evidence.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
