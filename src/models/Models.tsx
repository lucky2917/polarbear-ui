// Phase 3: inside our models. A live picture of the data flowing from the exchange through the
// engine into polarbear-core's models and out to the screen, one stock run through the
// analysis step by step, today's Morning Edge, and the evidence behind each model.

import { useEffect, useState } from 'react'
import { ErrorState } from '../components/ErrorState.tsx'
import type { EdgeDay } from '../data/contract.ts'
import { alerts, edge as liveEdge, edgeScore, feeds, useAll, useNow, useTopics, useValue } from '../data/live.ts'
import { fetchEdge } from '../data/models.ts'
import { formatBps, formatQty, MISSING } from '../format.ts'
import { ShadowHeader } from '../predictions/Predictions.tsx'
import { STATUS_CHIP } from '../predictions/describe.ts'
import { EdgeLadder } from './EdgeLadder.tsx'
import { MODEL_CARDS } from './facts.ts'
import { PipelineDiagram, PipelineList, type EdgeSpec, type NodeSpec } from './Pipeline.tsx'
import { activity, formatBound, formatRate, usePipeline, type Reading } from './pipeline.ts'
import { runAnalysis, Think, type Run } from './Think.tsx'
import styles from './Models.module.css'

const TOPICS = ['edge', 'alerts', 'edge_score', 'feeds']
const ALERT_BURST_MS = 4_000
const FALLBACK_SYMBOL = 'RELIANCE'

type Live = {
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

function stages(live: Live): { nodes: NodeSpec[]; edges: EdgeSpec[] } {
  const p = live.reading?.pipeline
  const call = live.edge?.call
  const market = activity(live.reading?.inputsPerSec)
  const thinking = live.running ? 1 : 0
  const lag = p && p.feedLag.count > 0 ? ` · lag p99 ${formatBound(p.feedLag.p99Ns)}` : ''
  const nodes: NodeSpec[] = [
    { id: 'feed', x: 110, y: 70, title: 'Market feed', sub: live.market ? (live.market.source === 'sim' ? 'Simulated feed' : 'Angel One') : MISSING, metric: `${formatRate(live.market?.msgsPerSec, 'msg')}${lag}` },
    { id: 'hot', x: 355, y: 70, title: 'Engine hot loop', sub: formatRate(live.reading?.inputsPerSec, 'input'), metric: `p99 ${formatBound(p?.tick.p99Ns)} a tick` },
    { id: 'bars', x: 600, y: 70, title: 'Quotes and candles', sub: '1m to 1D bars from trades', metric: p ? `${formatQty(p.tick.count)} ticks so far` : MISSING },
    { id: 'clients', x: 1090, y: 70, title: 'Your screen', sub: p ? `${formatQty(p.clients)} connected` : MISSING, metric: `flush p99 ${formatBound(p?.flush.p99Ns)}` },
    { id: 'ctx', x: 600, y: 230, title: '5-minute bars', sub: '512-bar context, 31 inputs' },
    { id: 'chronos', x: 845, y: 190, title: 'Chronos-2', sub: 'Fine-tuned on NSE bars', model: true, busy: live.running },
    { id: 'shock', x: 845, y: 270, title: 'Big-move model', sub: 'LightGBM, 31 inputs', model: true, busy: live.running },
    {
      id: 'analysis', x: 1090, y: 230, title: 'Ranges and risk', busy: live.running,
      sub: live.lastRun ? `Last: ${live.lastRun.symbol}` : 'Not run yet',
      metric: live.running ? 'Running now' : live.lastRun ? `took ${(live.lastRun.ms / 1000).toFixed(1)} s` : MISSING,
    },
    { id: 'nse', x: 110, y: 360, title: 'NSE evening files', sub: 'Bhavcopy, delivery, F&O OI' },
    { id: 'edgeIn', x: 600, y: 360, title: '63 inputs a stock', sub: call ? `Data through ${call.dataThrough}` : 'Every session since 2016' },
    { id: 'edgeModel', x: 845, y: 360, title: 'Morning Edge', sub: '3 LightGBM seeds', metric: call?.model ?? MISSING, model: true },
    {
      id: 'edgeOut', x: 1090, y: 360, title: 'Buy 25 · Sell 25', busy: live.netBps !== undefined,
      sub: live.edge ? `${STATUS_CHIP[live.edge.status].label}, ${live.edge.session}` : MISSING,
      metric: live.netBps !== undefined ? `live net ${formatBps(live.netBps)}` : 'live score in session',
    },
    { id: 'filings', x: 110, y: 470, title: 'NSE filings', sub: 'Read as they are published' },
    { id: 'finbert', x: 845, y: 470, title: 'FinBERT', sub: 'Reads each filing', model: true, busy: live.alertBurst },
    { id: 'alertsOut', x: 1090, y: 470, title: 'Live alerts', sub: 'Today', metric: `${live.filings} filings · ${live.risks} risk`, busy: live.alertBurst },
    { id: 'orders', x: 110, y: 580, title: 'Your paper orders', sub: 'No real orders, ever' },
    { id: 'match', x: 355, y: 580, title: 'Order matching', sub: 'Walks the order book', metric: `p99 ${formatBound(p?.order.p99Ns)}` },
    { id: 'ledger', x: 600, y: 580, title: 'Postgres ledger', sub: 'Batched every 200 ms', metric: `write p99 ${formatBound(p?.ledger.p99Ns)}` },
  ]
  const orders = activity(live.reading?.ordersPerSec)
  const edges: EdgeSpec[] = [
    { from: 'feed', to: 'hot', activity: market },
    { from: 'hot', to: 'bars', activity: market },
    { from: 'bars', to: 'clients', activity: market },
    { from: 'bars', to: 'ctx', activity: thinking },
    { from: 'ctx', to: 'chronos', activity: thinking },
    { from: 'ctx', to: 'shock', activity: thinking },
    { from: 'chronos', to: 'analysis', activity: thinking },
    { from: 'shock', to: 'analysis', activity: thinking },
    { from: 'nse', to: 'edgeIn', activity: 0 },
    { from: 'edgeIn', to: 'edgeModel', activity: 0 },
    { from: 'edgeModel', to: 'edgeOut', activity: live.netBps !== undefined ? 0.1 : 0 },
    { from: 'filings', to: 'finbert', activity: live.alertBurst ? 0.6 : 0 },
    { from: 'finbert', to: 'alertsOut', activity: live.alertBurst ? 0.6 : 0 },
    { from: 'shock', to: 'alertsOut', activity: live.alertBurst ? 0.3 : 0 },
    { from: 'hot', to: 'match', activity: market },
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
  const { nodes, edges } = stages(live)

  return (
    <div className={styles.page}>
      <ShadowHeader title="Inside our models" mock={false} />

      <section className={styles.section} aria-labelledby="flow">
        <header className={styles.sectionHead}>
          <h2 id="flow">Live data flow</h2>
          <p className={styles.caption}>
            Every number is measured by the engine now. Timings are the upper bound of the bucket holding that percentile, since the engine started. Dots move only where data is moving.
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
          <p className={styles.caption}>From polarbear-core's specification. Every figure was measured on data the model never trained on.</p>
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
