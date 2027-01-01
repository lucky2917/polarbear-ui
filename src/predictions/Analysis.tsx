import { ArrowLeft, CircleSlash } from 'lucide-react'
import { Suspense, useState } from 'react'
import { Await, Link, useLoaderData, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { Analysis, EdgeDay, Horizon, Reason } from '../data/contract.ts'
import { fetchAlerts, fetchAnalysis, fetchEdge, type AnalysisResult } from '../data/models.ts'
import { useFeature } from '../data/platform.ts'
import { formatPercent, formatPrice, formatShare, formatTime, MISSING } from '../format.ts'
import { PriceChart } from '../overview/PriceChart.tsx'
import { News } from '../overview/SidePanel.tsx'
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

/** Where the stock stands on today's lists: a rank for the figure and the list it belongs to under it. */
function placeIn(edge: EdgeDay | null, symbol: string): { rank: string; note: string } {
  if (!edge?.call) return { rank: MISSING, note: 'no lists today' }
  for (const side of ['buy', 'sell'] as const) {
    const list = edge.call[side]
    const i = list.findIndex((p) => p.symbol === symbol)
    if (i < 0) continue
    const weight = list[i].weight
    const { title } = EDGE_LISTS[side]
    return { rank: `${i + 1} of ${list.length}`, note: weight === undefined ? title : `${title}, ${formatShare(weight)} of the money` }
  }
  // A free plan sees only each list's top 5, so a stock not among them may still be on a list.
  return { rank: MISSING, note: edge.call.lockedBuy || edge.call.lockedSell ? "not in the top 5 of today's lists" : "not on today's lists" }
}

function StateBox({ text }: { text: string }) {
  return <p className={styles.state}><CircleSlash {...ICON} />{text}</p>
}

function RangeRow({ horizon, scale, price }: { horizon: Horizon; scale: number; price?: number }) {
  const at = (pct: number) => `${50 + (pct / scale) * 50}%`
  const level = (pct: number) => price !== undefined && <small>{formatPrice(price * (1 + pct / 100))}</small>
  return (
    <li className={styles.range}>
      <p className={styles.horizon}>Next {horizon.minutes} min <span>middle {formatPercent(horizon.medianPct)}</span></p>
      <p className={styles.end}>{formatPercent(horizon.lowPct)}{level(horizon.lowPct)}</p>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.zero} />
        <span className={styles.span} style={{ left: at(horizon.lowPct), right: `calc(100% - ${at(horizon.highPct)})` }} />
        <span className={styles.median} style={{ left: at(horizon.medianPct) }} />
      </span>
      <p className={styles.end}>{formatPercent(horizon.highPct)}{level(horizon.highPct)}</p>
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
        <li key={i}>
          <ProLock what="Its Morning Edge outlook today" detail="Its chance to beat the 500 today and its rank among them. Free shows it for today's top 5 on each list." />
        </li>
      ) : (
        <li key={i}>
          <span className={styles.reasonMeta}>
            <span className={styles.kind}>{r.kind}</span>
            {r.sign && <span className={styles.sign}>{r.sign}</span>}
            {r.t !== undefined && <time>{formatTime(r.t).slice(0, 5)}</time>}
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

/** The ready forecast, or the words that say why there is none. */
function readable(result: AnalysisResult | undefined): { forecast?: Analysis & { horizons: Horizon[] }; why?: string; stamped?: Analysis } {
  if (!result) return {}
  if (result.state !== 'ready') return { why: ANALYSIS_TEXT[result.state] }
  const a = result.analysis
  if (a.status !== 'ok' || !a.horizons) return { why: ANALYSIS_TEXT[a.status === 'ok' ? 'unreadable' : a.status], stamped: a }
  return { forecast: { ...a, horizons: a.horizons }, stamped: a }
}

function Ranges({ forecast: a }: { forecast: Analysis & { horizons: Horizon[] } }) {
  const scale = Math.max(...a.horizons.flatMap((h) => [Math.abs(h.lowPct), Math.abs(h.highPct)]), 0.01)
  return (
    <section aria-label="Ranges" className={styles.block}>
      <h2>Where the price should stay</h2>
      <ul className={styles.ranges}>
        {a.horizons.map((h) => <RangeRow key={h.minutes} horizon={h} scale={scale} price={a.price} />)}
      </ul>
      <p className={styles.note}>
        The move stays inside its range 8 times in 10. It says nothing about direction.
        {a.price !== undefined && <> Levels start from {formatPrice(a.price)}, the bar's close.</>}
      </p>
    </section>
  )
}

const WAITING = `Running our models, usually under ${USUAL_RUN_SECONDS} s`
type Tab = 'reasons' | 'news' | 'alerts'

/** The page around one run; `result` is missing while it runs. */
function AnalysisView({ result }: { result?: AnalysisResult }) {
  const { symbol, edge, alerts } = useLoaderData<typeof analysisLoader>()
  const { revalidate, state } = useRevalidator()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('reasons')
  const running = state === 'loading' || !result
  const own = alerts?.filter((a) => a.symbol === symbol) ?? []
  const mock = Boolean(edge?.mock || alerts?.some((a) => a.mock))
  const { forecast, why, stamped } = readable(result)
  const place = placeIn(edge, symbol)
  const reasons = forecast?.reasons ?? []
  const tabs = [
    { value: 'reasons' as const, label: 'Reasons', count: reasons.length || undefined },
    { value: 'news' as const, label: 'News' },
    { value: 'alerts' as const, label: "Today's alerts", count: own.length || undefined },
  ]
  return (
    <div className={screen.screen}>
      <Hero
        label={symbol}
        kicker={
          <>
            <Chip tone="warn">Signals only</Chip>
            <Link to="/predictions" className={styles.back}><ArrowLeft {...ICON} />All predictions</Link>
          </>
        }
        title={symbol}
        figure={
          forecast && (
            <HeroFigure
              value={forecast.shockRisk30 === undefined ? MISSING : formatShare(forecast.shockRisk30)}
              words={forecast.shockRisk30 === undefined ? 'big-move risk, measured on the half hour from 10:00 to 14:30' : 'risk of a big move in the next 30 minutes'}
            />
          )
        }
        figures={
          <>
            {forecast?.pBeatMarketToday !== undefined && <Figure label="Chance today" note="to beat the market">{formatShare(forecast.pBeatMarketToday)}</Figure>}
            <Figure label="Morning Edge rank" note={place.note}>{place.rank}</Figure>
          </>
        }
        lede={SHADOW_NOTE}
        aside={
          <div className={screen.buttons}>
            <Button variant="secondary" onClick={() => void navigate(`/symbol/${encodeURIComponent(symbol)}`)}>Chart and depth</Button>
            <Button variant="primary" disabled={running} onClick={() => void revalidate()}>{running ? 'Running' : 'Refresh'}</Button>
          </div>
        }
      >
        {mock && <MockNote />}
      </Hero>
      <div className={screen.columns} data-detail="">
        <div className={screen.detail}>
          {result?.state !== 'unknown_symbol' && <PriceChart symbol={symbol} />}
          <div className={`${screen.panel} ${styles.forecast}`}>
            {forecast ? <Ranges forecast={forecast} /> : why ? <StateBox text={why} /> : <p className={styles.waiting} role="status">{WAITING}</p>}
            {stamped && <Stamp analysis={stamped} />}
          </div>
        </div>
        <section className={screen.panel} aria-label="Details">
          <div className={screen.panelHead}><Tabs label="Reasons, news and alerts" tabs={tabs} value={tab} onChange={setTab} /></div>
          <div key={tab} className={tab === 'alerts' && own.length > 0 ? `${screen.scroll} ${styles.flush}` : screen.scroll} tabIndex={0}>
            {tab === 'reasons' ? (
              forecast && reasons.length > 0 ? (
                <section aria-label="Reasons"><Reasons analysis={forecast} /></section>
              ) : (
                <p className={styles.note}>{result ? 'There are no reasons without a forecast.' : WAITING}</p>
              )
            ) : tab === 'news' ? (
              <News symbol={symbol} />
            ) : alerts === null ? (
              <p className={styles.note}>The alerts could not be read.</p>
            ) : own.length === 0 ? (
              <p className={styles.note}>No alerts for {symbol} today.</p>
            ) : (
              <AlertList alerts={own} />
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export function AnalysisPage() {
  const { analysis } = useLoaderData<typeof analysisLoader>()
  return (
    <Suspense fallback={<AnalysisView />}>
      <Await resolve={analysis} errorElement={<AnalysisView result={{ state: 'core_unavailable' }} />}>
        {(result: AnalysisResult) => <AnalysisView result={result} />}
      </Await>
    </Suspense>
  )
}
