// The Morning Edge (UI-SPEC 7.9, D-129): a session's picks as two short lists with the chosen stock beside them. How the
// lists were made, every scored session and the agents that trade them are the panel's other tabs.

import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLoaderData, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { EdgeDay, SessionScore, TrackRecord } from '../data/contract.ts'
import { fetchAlertPage, fetchEdge, fetchEdgeLive, fetchTrackRecord, type EdgeLiveResult } from '../data/models.ts'
import { useFeature } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatBps, formatPercent, formatQty, formatSession, formatShare, formatTime, MISSING, sessionWeekday } from '../format.ts'
import { PriceChart } from '../overview/PriceChart.tsx'
import { headline, istToday, picksCount, showsLive, STATUS_CHIP, statusLine, stepSession, TOO_FEW_SESSIONS } from './describe.ts'
import { Funnel } from './funnel/Funnel.tsx'
import { InActionPanel } from './InAction.tsx'
import { PickDetail } from './PickDetail.tsx'
import { Picks } from './Picks.tsx'
import { pickRows, type PickSide } from './picks.ts'
import { MockNote, SHADOW_NOTE, show, signOf, Unreadable } from './shared.tsx'
import edgeStyles from './Edge.module.css'
import styles from './Predictions.module.css'

const RecordChart = lazy(() => import('./RecordChart.tsx'))

// UI-SPEC 7.9: polled until the stream client exists (M2).
const POLL_MS = 15_000
const LIVE_MS = 30_000
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export async function predictionsLoader({ request }: LoaderFunctionArgs) {
  const session = new URL(request.url).searchParams.get('session')
  const [edge, alertPage, record] = await Promise.all([fetchEdge(session), fetchAlertPage(session), fetchTrackRecord()])
  return { edge, alerts: alertPage?.items ?? null, delayedMinutes: alertPage?.delayedMinutes, record, now: Date.now() }
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

const usePageVisible = () => useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'visible')

/**
 * The session's live score, asked for on load and every 30 s while the page is visible, until the official score
 * exists. A plan without it is never asked for it (contract section 9).
 */
function useEdgeLive(edge: EdgeDay | null, official: SessionScore | undefined): EdgeLiveResult | undefined {
  const visible = usePageVisible()
  const allowed = useFeature('fullPredictions')
  const session = edge?.call && !official && allowed ? edge.session : undefined
  const asked = useRequest(session && visible ? `edge-live|${session}` : undefined, () => fetchEdgeLive(session ?? ''), LIVE_MS).data
  return allowed === false && edge?.call && !official ? { state: 'locked' } : asked
}

const movePercent = (move: number) => formatPercent(move * 100)

function SessionStepper({ session, today }: { session: string; today: string }) {
  const navigate = useNavigate()
  const go = (s: string) => navigate(`/predictions?session=${s}`)
  return (
    <div role="group" aria-label="Session" className={styles.stepper}>
      <Button variant="ghost" aria-label="Earlier session" onClick={() => go(stepSession(session, -1))}>
        <ChevronLeft {...ICON} />
      </Button>
      <input
        type="date"
        aria-label="Session date"
        className={styles.date}
        value={session}
        max={today}
        onChange={(e) => e.target.value && go(e.target.value)}
      />
      <Button variant="ghost" aria-label="Later session" disabled={session >= today} onClick={() => go(stepSession(session, 1))}>
        <ChevronRight {...ICON} />
      </Button>
    </div>
  )
}

const LIVE_STATE_TEXT = {
  missing: 'Live score is not available yet',
  unreadable: 'The live score could not be read.',
  failed: 'Could not load the live score. Trying again in 30 s.',
} as const

function Figure({ label, children, note, sign }: { label: string; children: ReactNode; note?: string; sign?: number }) {
  return <div className={screen.figure}><dt>{label}</dt><dd><span data-sign={sign}>{children}</span></dd>{note && <dd className={screen.note}>{note}</dd>}</div>
}

/** The session's score in figures: official once it exists, else live, else why there is none yet. */
function Score({ official, result }: { official?: SessionScore; result?: EdgeLiveResult }) {
  if (official) {
    return (
      <section aria-label="Score" className={edgeStyles.score}>
        <dl className={screen.figures}>
          <Figure label="Score" note="from NSE's open and close">Official</Figure>
          <Figure label="Outperformers" note="above the market">{formatShare(official.buysBeat, 0)}</Figure>
          <Figure label="Underperformers" note="below the market">{formatShare(official.sellsLagged, 0)}</Figure>
          <Figure label="Model said" note="average chance">{formatShare(official.said)}</Figure>
        </dl>
      </section>
    )
  }
  const live = result?.state === 'ready' ? result.live : undefined
  const why = result && result.state !== 'ready' && result.state !== 'locked' ? LIVE_STATE_TEXT[result.state] : live?.waiting
  return (
    <section aria-label="Live score" className={edgeStyles.score}>
      {result?.state === 'locked' ? (
        <ProLock what="The live score, as the market moves" detail="Pro scores today's picks from live prices through the session." />
      ) : why !== undefined ? (
        <p className={edgeStyles.waiting}>{why}</p>
      ) : (
        <dl className={screen.figures}>
          <Figure label="Outperformers" sign={signOf(live?.leadersMove)} note={`${show(live?.leadersBeating, (p) => formatShare(p, 0))} ahead`}>{show(live?.leadersMove, movePercent)}</Figure>
          <Figure label="Underperformers" sign={signOf(live?.laggardsMove)} note={`${show(live?.laggardsLagging, (p) => formatShare(p, 0))} behind`}>{show(live?.laggardsMove, movePercent)}</Figure>
          <Figure label="Market average" sign={signOf(live?.average)} note="of the 500">{show(live?.average, movePercent)}</Figure>
          <Figure label="Priced" note={live ? `as of ${formatTime(live.asOfT)}` : undefined}>{live?.priced === undefined || live.picks === undefined ? MISSING : `${live.priced} of ${live.picks}`}</Figure>
        </dl>
      )}
      {live?.waiting !== undefined && <p className={screen.when}>as of {formatTime(live.asOfT)}</p>}
    </section>
  )
}

type HeadProps = { edge: EdgeDay | null; today: string; official?: SessionScore; result?: EdgeLiveResult }

function Head({ edge, today, official, result }: HeadProps) {
  const live = result?.state === 'ready' ? result.live : undefined
  const { figure, words } = edge ? headline(edge, official, live, today) : { figure: undefined, words: '' }
  const picks = edge?.call && picksCount(edge.call)
  const chip = edge && STATUS_CHIP[edge.status]
  return (
    <header className={screen.headline} aria-label="Morning Edge">
      <div className={screen.money}>
        <div className={edgeStyles.title}>
          <h1>Morning Edge</h1>
          <Chip tone="warn">Signals only</Chip>
          {chip && <Chip tone={chip.tone}>{chip.label}</Chip>}
        </div>
        {figure !== undefined ? (
          <>
            <p className={screen.big} data-sign={Math.sign(figure)} data-move><span>{formatBps(figure)}</span></p>
            <p className={screen.when}>{words}</p>
          </>
        ) : picks ? (
          <>
            <p className={screen.big}><span>{formatQty(picks.total)}</span></p>
            <p className={screen.when}>{picks.words}</p>
          </>
        ) : null}
      </div>
      {edge?.call && <Score official={official} result={result} />}
      <div className={screen.controls}>
        {edge && (
          <div className={edgeStyles.session}>
            <span>{sessionWeekday(edge.session)} {formatSession(edge.session)}</span>
            <SessionStepper session={edge.session} today={today} />
          </div>
        )}
      </div>
    </header>
  )
}

/** What the lists were made from and when, with what they are not: one quiet line under the head. */
function Basis({ edge, mock }: { edge: EdgeDay | null; mock: boolean }) {
  const call = edge?.call
  const parts = [
    edge && statusLine(edge).replace(/\.?$/, '.'),
    call && `NSE data through ${formatSession(call.dataThrough)}${call.filingsThroughT === undefined ? '' : `, filings through ${formatTime(call.filingsThroughT).slice(0, 5)}`}.`,
    SHADOW_NOTE,
  ].filter(Boolean)
  return <div className={edgeStyles.basis}><p>{parts.join(' ')}</p>{mock && <MockNote />}</div>
}

function Record({ record }: { record: TrackRecord | null }) {
  if (record === null) return <Unreadable>The track record could not be read.</Unreadable>
  const e = record.edge
  const share = (p: number | undefined) => (p === undefined ? MISSING : formatShare(p, 0))
  return (
    <>
      <div className={styles.recordHead}>
        <h2>Scored sessions</h2>
        {record.scoredT !== undefined && <span className={styles.caption}>Scored {formatTime(record.scoredT)} IST</span>}
        <Link to="/predictions/history" className={styles.more}>See every past day<ArrowRight {...ICON} /></Link>
      </div>
      <dl className={styles.metrics}>
        <div><dt>Sessions</dt><dd>{e.sessions}</dd></div>
        <div><dt>Average net per trade</dt><dd>{e.netBpsPerTrade === undefined ? MISSING : formatBps(e.netBpsPerTrade)}</dd></div>
        <div><dt>t-statistic</dt><dd>{e.t === undefined ? MISSING : e.t.toFixed(2)}</dd></div>
        <div><dt>Winning sessions</dt><dd>{share(e.winningSessions)}</dd></div>
        <div><dt>Outperformers ahead</dt><dd>{share(e.buysBeat)}</dd></div>
        <div><dt>Underperformers behind</dt><dd>{share(e.sellsLagged)}</dd></div>
        <div><dt>Model said</dt><dd>{e.said === undefined ? MISSING : formatShare(e.said)}</dd></div>
      </dl>
      {e.sessions < TOO_FEW_SESSIONS && <p className={styles.caption}>Too few sessions to judge yet.</p>}
      {e.bySession.length > 0 && (
        <div className={edgeStyles.record}>
          <Suspense fallback={<div className={styles.chart} />}>
            <RecordChart sessions={e.bySession} />
          </Suspense>
          <table className={`${table.table} ${screen.table} ${edgeStyles.sessions}`} aria-label="Every scored session">
            <thead>
              <tr>
                <th scope="col">Session</th>
                <th scope="col" className={table.num}>Net per trade</th>
                <th scope="col" className={table.num}>Outperformers ahead</th>
                <th scope="col" className={table.num}>Underperformers behind</th>
                <th scope="col" className={table.num} data-hide="phone">Model said</th>
              </tr>
            </thead>
            <tbody>
              {[...e.bySession].reverse().map((s) => (
                <tr key={s.session}>
                  <td><Link to={`/predictions?session=${s.session}`} className={screen.pick}>{formatSession(s.session)}</Link></td>
                  <td className={table.num} data-sign={Math.sign(s.netBps)}>{formatBps(s.netBps)}</td>
                  <td className={table.num}>{formatShare(s.buysBeat, 0)}</td>
                  <td className={table.num}>{formatShare(s.sellsLagged, 0)}</td>
                  <td className={table.num} data-hide="phone">{formatShare(s.said)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {record.bigMove && (
        <p className={styles.caption}>
          Big-move warnings: {record.bigMove.calls} scored; the model said {share(record.bigMove.said)} and{' '}
          {share(record.bigMove.happened)} happened.
        </p>
      )}
    </>
  )
}

type Tab = 'picks' | 'how' | 'results' | 'agents'

export function Predictions() {
  const { edge, alerts, delayedMinutes, record, now } = useLoaderData<typeof predictionsLoader>()
  const { revalidate } = useRevalidator()
  const [tab, setTab] = useState<Tab>('picks')
  const [chosen, setChosen] = useState<{ side: PickSide; symbol: string }>()

  useEffect(() => {
    const timer = setInterval(() => void revalidate(), POLL_MS)
    return () => clearInterval(timer)
  }, [revalidate])

  const official = edge ? record?.edge.bySession.find((s) => s.session === edge.session) : undefined
  const result = useEdgeLive(edge, official)
  const today = istToday(now)
  const call = edge?.call
  // Live prices belong to today's session only; an older one shows its picks without a move.
  const moves = Boolean(edge && showsLive(edge.session, now, official !== undefined))
  const liveNow = moves && result?.state === 'ready' ? result.live : undefined
  const mock = Boolean(edge?.mock || record?.mock || alerts?.some((a) => a.mock))
  const rows = call ? [...pickRows(call, 'buy', liveNow), ...pickRows(call, 'sell', liveNow)] : []
  const pick = rows.find((p) => p.symbol === chosen?.symbol && p.side === chosen.side) ?? rows[0]
  const total = call && picksCount(call).total
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'picks', label: 'Picks', count: total },
    { value: 'how', label: 'How they were chosen' },
    { value: 'results', label: 'Results', count: record?.edge.sessions },
    { value: 'agents', label: 'Agents' },
  ]
  return (
    <div className={screen.screen}>
      <Head edge={edge} today={today} official={official} result={result} />
      <Basis edge={edge} mock={mock} />
      <div className={screen.columns} data-detail={edge ? '' : undefined}>
        <section aria-label="Morning Edge" className={screen.panel}>
          <div className={screen.panelHead}><Tabs label="Morning Edge" tabs={tabs} value={tab} onChange={setTab} /></div>
          {tab === 'results' ? (
            <div className={`${screen.body} ${edgeStyles.results}`}><Record record={record} /></div>
          ) : tab === 'agents' ? (
            <div className={screen.body}><InActionPanel /></div>
          ) : edge === null ? (
            <Unreadable>The lists could not be read; nothing is shown.</Unreadable>
          ) : !call ? (
            <p className={`${screen.body} ${screen.none}`}>There are no lists to show. Use the arrows above to open another session.</p>
          ) : tab === 'how' ? (
            <div className={screen.body}><Funnel edge={edge} live={liveNow} official={official} /></div>
          ) : (
            <Picks call={call} live={liveNow} moves={moves} selected={pick?.symbol} onSelect={(p) => setChosen({ side: p.side, symbol: p.symbol })} />
          )}
        </section>
        {edge && (
          <div className={screen.detail}>
            {pick && <PriceChart symbol={pick.symbol} />}
            <PickDetail edge={edge} pick={pick} live={moves} past={edge.session !== today} alerts={alerts} picks={new Set(rows.map((p) => p.symbol))} delayedMinutes={delayedMinutes} />
          </div>
        )}
      </div>
    </div>
  )
}

export function PredictionsError() {
  const { revalidate } = useRevalidator()
  return <ErrorState message="Could not load our models' outputs." onRetry={() => void revalidate()} />
}
