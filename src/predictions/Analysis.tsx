import { ArrowLeft, CircleSlash } from 'lucide-react'
import { Suspense } from 'react'
import { Await, Link, useLoaderData, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { Hero } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import type { Analysis, EdgeDay, Horizon, Reason } from '../data/contract.ts'
import { fetchAlerts, fetchAnalysis, fetchEdge, type AnalysisResult } from '../data/models.ts'
import { useFeature } from '../data/platform.ts'
import { formatPercent, formatPrice, formatShare, formatTime, MISSING } from '../format.ts'
import { ANALYSIS_TEXT, EDGE_LISTS } from './describe.ts'
import { AlertList } from './AlertList.tsx'
import { MockNote, SHADOW_NOTE } from './shared.tsx'
import styles from './Analysis.module.css'

// Runs through the engine took 13 to 20 s on 2026-10-30 at a past bar; live runs also refresh filings first.
const USUAL_RUN_SECONDS = 30
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export async function analysisLoader({ params }: LoaderFunctionArgs) {
  const symbol = (params.symbol ?? '').toUpperCase()
  const [edge, alerts] = await Promise.all([fetchEdge(null), fetchAlerts(null)])
  // Not awaited: a run can take a while, and the page shows everything else meanwhile.
  return { symbol, edge, alerts, analysis: fetchAnalysis(symbol) }
}

function placeIn(edge: EdgeDay | null, symbol: string): string {
  if (!edge?.call) return MISSING
  for (const side of ['buy', 'sell'] as const) {
    const list = edge.call[side]
    const i = list.findIndex((p) => p.symbol === symbol)
    if (i < 0) continue
    const weight = list[i].weight
    const { title, owner } = EDGE_LISTS[side]
    const share = weight === undefined ? '' : `, ${formatShare(weight)} of the ${owner} money`
    return `${title}, ${i + 1} of ${list.length}${share}`
  }
  // A free plan sees only each list's top 5, so a stock not among them may still be on a list.
  return edge.call.lockedBuy || edge.call.lockedSell ? "Not in the top 5 of today's lists" : "Not on today's lists"
}

function StateBox({ text }: { text: string }) {
  return <p className={styles.state}><CircleSlash {...ICON} />{text}</p>
}

function RangeRow({ horizon, scale, price }: { horizon: Horizon; scale: number; price?: number }) {
  const at = (pct: number) => `${50 + (pct / scale) * 50}%`
  const level = (pct: number) => (price === undefined ? null : formatPrice(price * (1 + pct / 100)))
  const low = level(horizon.lowPct)
  const high = level(horizon.highPct)
  return (
    <li className={styles.range}>
      <span className={styles.horizon}>Next {horizon.minutes} min</span>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.zero} />
        <span className={styles.span} style={{ left: at(horizon.lowPct), right: `calc(100% - ${at(horizon.highPct)})` }} />
        <span className={styles.median} style={{ left: at(horizon.medianPct) }} />
      </span>
      <span className={styles.rangeText}>
        {formatPercent(horizon.lowPct)} to {formatPercent(horizon.highPct)}{' '}
        <span className={styles.muted}>(middle {formatPercent(horizon.medianPct)})</span>
        {low && high && <span className={styles.muted}> · {low} to {high}</span>}
      </span>
    </li>
  )
}

/**
 * A free plan gets a stock's Morning Edge outlook only for the lists' free top 5; for any other stock the engine sends
 * no chance and an outlook reason saying it is Pro's, which reads as the lock it is.
 */
const lockedOutlook = (r: Reason, a: Analysis, allowed: boolean | undefined) => r.kind === 'outlook' && a.pBeatMarketToday === undefined && allowed === false

function Reasons({ analysis }: { analysis: Analysis }) {
  const allowed = useFeature('fullPredictions')
  return (
    <ol className={styles.reasons}>
      {(analysis.reasons ?? []).map((r, i) => lockedOutlook(r, analysis, allowed) ? (
        <li key={i} className={styles.locked}>
          <ProLock what="Its Morning Edge outlook today" detail="Its chance to beat the 500 today and its rank among them. Free shows it for today's top 5 on each list." />
        </li>
      ) : (
        <li key={i}>
          <span className={styles.reasonMeta}>
            <span className={styles.kind}>{r.kind}</span>
            {r.sign && <span className={styles.sign}>{r.sign}</span>}
            {r.t !== undefined && <time className={styles.muted}>{formatTime(r.t).slice(0, 5)}</time>}
          </span>
          <span>{r.text}</span>
        </li>
      ))}
    </ol>
  )
}

function Stamp({ analysis }: { analysis: Analysis }) {
  return (
    <p className={styles.stamp}>
      {analysis.asofT !== undefined && <>Bar {formatTime(analysis.asofT).slice(0, 5)} IST, </>}
      computed {formatTime(analysis.computedT)}
      {analysis.cached && <Chip tone="warn">Cached</Chip>}
      {analysis.mock && <Chip tone="warn">Mock</Chip>}
    </p>
  )
}

function AnalysisBody({ result }: { result: AnalysisResult }) {
  if (result.state !== 'ready') return <StateBox text={ANALYSIS_TEXT[result.state]} />
  const a = result.analysis
  if (a.status !== 'ok' || !a.horizons) {
    return (
      <>
        <StateBox text={ANALYSIS_TEXT[a.status === 'ok' ? 'unreadable' : a.status]} />
        <Stamp analysis={a} />
      </>
    )
  }
  const scale = Math.max(...a.horizons.flatMap((h) => [Math.abs(h.lowPct), Math.abs(h.highPct)]), 0.01)
  return (
    <>
      <section aria-label="Ranges" className={styles.block}>
        <h2>80% ranges</h2>
        <ul className={styles.ranges}>
          {a.horizons.map((h) => <RangeRow key={h.minutes} horizon={h} scale={scale} price={a.price} />)}
        </ul>
        <p className={styles.muted}>
          The move stays inside the range 8 times in 10. It says nothing about direction.
          {a.price !== undefined && <> Levels from {formatPrice(a.price)} at the bar's close.</>}
        </p>
      </section>
      <section aria-label="Big-move risk" className={styles.block}>
        <h2>Big-move risk, next 30 minutes</h2>
        <p className={styles.risk}>
          {a.shockRisk30 === undefined ? 'Measured on the half hour, from 10:00 to 14:30.' : formatShare(a.shockRisk30)}
        </p>
      </section>
      {a.reasons && a.reasons.length > 0 && (
        <section aria-label="Reasons" className={styles.block}>
          <h2>Reasons</h2>
          <Reasons analysis={a} />
        </section>
      )}
      <Stamp analysis={a} />
    </>
  )
}

export function AnalysisPage() {
  const { symbol, edge, alerts, analysis } = useLoaderData<typeof analysisLoader>()
  const { revalidate, state } = useRevalidator()
  const running = state === 'loading'
  const own = alerts?.filter((a) => a.symbol === symbol) ?? []
  const mock = Boolean(edge?.mock || alerts?.some((a) => a.mock))
  return (
    <div className={styles.page}>
      <Hero
        label={symbol}
        kicker={
          <>
            <Link to="/predictions" className={styles.back}><ArrowLeft {...ICON} />All predictions</Link>
            <Chip tone="warn">Signals only</Chip>
          </>
        }
        title={symbol}
        lede={SHADOW_NOTE}
      >
        {mock && <MockNote />}
      </Hero>
      <div className={styles.body}>
        <div className={styles.toolbar}>
          <p className={styles.place}>{placeIn(edge, symbol)}</p>
          <Button variant="secondary" disabled={running} onClick={() => void revalidate()}>Refresh</Button>
          {running && <span className={styles.muted}>Running our models, usually under {USUAL_RUN_SECONDS} s</span>}
        </div>
        <Suspense fallback={<p className={styles.muted}>Running our models, usually under {USUAL_RUN_SECONDS} s</p>}>
          <Await resolve={analysis} errorElement={<StateBox text={ANALYSIS_TEXT.core_unavailable} />}>
            {(result: AnalysisResult) => <AnalysisBody result={result} />}
          </Await>
        </Suspense>
        <section aria-label="Today's alerts" className={styles.block}>
          <h2>Today's alerts</h2>
          {alerts === null ? (
            <p className={styles.muted}>The alerts could not be read.</p>
          ) : own.length === 0 ? (
            <p className={styles.muted}>No alerts for {symbol} today.</p>
          ) : (
            <AlertList alerts={own} />
          )}
        </section>
      </div>
    </div>
  )
}
