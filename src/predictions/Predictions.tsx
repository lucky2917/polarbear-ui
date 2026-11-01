import { ChevronLeft, ChevronRight, CircleX } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, useLoaderData, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Segmented } from '../components/Segmented.tsx'
import type { Alert, EdgeDay, EdgePick, TrackRecord } from '../data/contract.ts'
import { fetchAlerts, fetchEdge, fetchTrackRecord } from '../data/models.ts'
import { formatBps, formatPercent, formatSession, formatShare, formatTime, MISSING, sessionWeekday } from '../format.ts'
import { EDGE_LISTS, istToday, sectorName, STATUS_CHIP, statusLine, stepSession, TOO_FEW_SESSIONS } from './describe.ts'
import styles from './Predictions.module.css'

const RecordChart = lazy(() => import('./RecordChart.tsx'))

// UI-SPEC 7.9: polled until the stream client exists (M2).
const POLL_MS = 15_000
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export async function predictionsLoader({ request }: LoaderFunctionArgs) {
  const session = new URL(request.url).searchParams.get('session')
  const [edge, alerts, record] = await Promise.all([fetchEdge(session), fetchAlerts(session), fetchTrackRecord()])
  return { edge, alerts, record, now: Date.now() }
}

function Unreadable({ children }: { children: ReactNode }) {
  return <p className={styles.unreadable}><CircleX {...ICON} />{children}</p>
}

export function ShadowHeader({ title, mock, children }: { title: string; mock: boolean; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.title}>
        {children}
        <h1>{title}</h1>
        <Chip tone="warn">Shadow</Chip>
      </div>
      <p className={styles.note}>Our models' predictions. They place no orders. Forecast, not advice.</p>
      {mock && <p className={styles.mock}>Mock data from the development server. These numbers are invented.</p>}
    </header>
  )
}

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

function EdgeHeader({ edge, today }: { edge: EdgeDay; today: string }) {
  const chip = STATUS_CHIP[edge.status]
  const call = edge.call
  return (
    <div className={styles.edgeHeader}>
      <div className={styles.sessionRow}>
        <h2>
          <span className={styles.weekday}>{sessionWeekday(edge.session)}</span> {formatSession(edge.session)}
        </h2>
        <Chip tone={chip.tone}>{chip.label}</Chip>
        <SessionStepper session={edge.session} today={today} />
      </div>
      <p className={styles.statusLine}>{statusLine(edge)}</p>
      {call && (
        <dl className={styles.facts}>
          <div><dt>Model</dt><dd><Chip tone="aurora">{call.model}</Chip></dd></div>
          <div><dt>NSE data through</dt><dd>{formatSession(call.dataThrough)}</dd></div>
          <div><dt>Filings through</dt><dd>{call.filingsThroughT === undefined ? MISSING : formatTime(call.filingsThroughT)}</dd></div>
          <div><dt>Ranked</dt><dd>{call.stocks} stocks</dd></div>
          <div><dt>Fund units skipped</dt><dd>{call.fundsSkipped ?? MISSING}</dd></div>
        </dl>
      )}
    </div>
  )
}

function ScoreCard({ edge, record }: { edge: EdgeDay; record: TrackRecord | null }) {
  const official = record?.edge.bySession.find((s) => s.session === edge.session)
  if (official) {
    return (
      <section aria-label="Score" className={styles.score}>
        <div className={styles.scoreHead}><h3>Score</h3><Chip tone="aurora">Official</Chip></div>
        <p className={styles.net} data-sign={Math.sign(official.netBps)}>
          {formatBps(official.netBps)} <span>net per trade after 7 bps</span>
        </p>
        <dl className={styles.scoreFacts}>
          <div><dt>Leaders beat the 500</dt><dd>{formatShare(official.buysBeat, 0)}</dd></div>
          <div><dt>Laggards lagged the 500</dt><dd>{formatShare(official.sellsLagged, 0)}</dd></div>
          <div><dt>Model said</dt><dd>{formatShare(official.said)}</dd></div>
        </dl>
        <p className={styles.caption}>From NSE's official open and close.</p>
      </section>
    )
  }
  if (!edge.call) return null
  return (
    <section aria-label="Live score" className={styles.score}>
      <div className={styles.scoreHead}><h3>Live score</h3></div>
      <p className={styles.net}>{MISSING} <span>net per trade after 7 bps</span></p>
      <dl className={styles.scoreFacts}>
        <div><dt>Leaders' move</dt><dd>{MISSING}</dd></div>
        <div><dt>Laggards' move</dt><dd>{MISSING}</dd></div>
        <div><dt>The 500's average</dt><dd>{MISSING}</dd></div>
        <div><dt>Leaders beating</dt><dd>{MISSING}</dd></div>
        <div><dt>Laggards lagging</dt><dd>{MISSING}</dd></div>
      </dl>
      <p className={styles.caption}>
        Live score needs market data. Unofficial, from live prices since the open. The official score uses NSE's
        official open and close after 17:45.
      </p>
    </section>
  )
}

function PickTable({ side, picks }: { side: keyof typeof EDGE_LISTS; picks: EdgePick[] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption>{EDGE_LISTS[side].title} <span className={styles.subtitle}>{EDGE_LISTS[side].subtitle}</span></caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Symbol</th>
            <th scope="col">Sector</th>
            <th scope="col" className={styles.num}><abbr title="Chance to beat the 500 today">Chance</abbr></th>
            <th scope="col" className={styles.num}><abbr title="Share of this list's money">Money</abbr></th>
            <th scope="col" className={styles.num}>Open</th>
            <th scope="col" className={styles.num}>Last</th>
            <th scope="col" className={styles.num}>Since open</th>
            <th scope="col">Right so far</th>
          </tr>
        </thead>
        <tbody>
          {picks.map((pick, i) => (
            <tr key={pick.symbol}>
              <td className={styles.rank}>{i + 1}</td>
              <td><Link to={`/predictions/${encodeURIComponent(pick.symbol)}`} className={styles.symbol}>{pick.symbol}</Link></td>
              <td className={styles.sector}>{sectorName(pick.sector) ?? MISSING}</td>
              <td className={styles.num}>{formatShare(pick.chance)}</td>
              <td className={styles.num}>{pick.weight === undefined ? MISSING : formatShare(pick.weight)}</td>
              <td className={styles.num}>{MISSING}</td>
              <td className={styles.num}>{MISSING}</td>
              <td className={styles.num}>{MISSING}</td>
              <td>{MISSING}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Lists({ edge }: { edge: EdgeDay }) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy')
  if (!edge.call) return null
  const { buy, sell, dropped } = edge.call
  return (
    <div className={styles.lists} data-side={side}>
      <div className={styles.sideTabs}>
        <Segmented label="List" options={[{ value: 'buy', label: EDGE_LISTS.buy.tab }, { value: 'sell', label: EDGE_LISTS.sell.tab }] as const} value={side} onChange={setSide} />
      </div>
      <div className={styles.pair}>
        <div data-list="buy"><PickTable side="buy" picks={buy} /></div>
        <div data-list="sell"><PickTable side="sell" picks={sell} /></div>
      </div>
      {dropped.length > 0 && (
        <section aria-label="Dropped by the gap check" className={styles.dropped}>
          <h3>Dropped by the gap check</h3>
          <ul>
            {dropped.map((d) => (
              <li key={d.symbol}>
                <Link to={`/predictions/${encodeURIComponent(d.symbol)}`} className={styles.symbol}>{d.symbol}</Link>
                <span>{EDGE_LISTS[d.side].title}</span>
                <span className={styles.numText}>pre-open gap {formatPercent(d.gapPct)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const KINDS = [
  { value: 'all', label: 'All' },
  { value: 'risk', label: 'Risk' },
  { value: 'filing', label: 'Filings' },
] as const

export function AlertList({ alerts }: { alerts: Alert[] }) {
  return (
    <ol className={styles.alerts}>
      {alerts.map((a, i) => (
        <li key={`${a.t}-${a.symbol}-${i}`} data-kind={a.kind}>
          <div className={styles.alertHead}>
            <time className={styles.numText}>{formatTime(a.t).slice(0, 5)}</time>
            <Link to={`/predictions/${encodeURIComponent(a.symbol)}`} className={styles.symbol}>{a.symbol}</Link>
            <span className={styles.alertKind}>
              {a.kind === 'risk' ? `Big-move risk ${a.risk === undefined ? MISSING : formatShare(a.risk)}` : a.category}
            </span>
          </div>
          <p>{a.text}</p>
        </li>
      ))}
    </ol>
  )
}

function AlertsRail({ alerts, picks }: { alerts: Alert[] | null; picks: Set<string> }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('all')
  const [picksOnly, setPicksOnly] = useState(false)
  if (alerts === null) return <Unreadable>The alerts could not be read.</Unreadable>
  const shown = alerts.filter((a) => (kind === 'all' || a.kind === kind) && (!picksOnly || picks.has(a.symbol)))
  return (
    <>
      <div className={styles.railHead}>
        <h2>Alerts</h2>
        <Segmented label="Alert kind" options={KINDS} value={kind} onChange={setKind} />
        <label className={styles.check}>
          <input type="checkbox" checked={picksOnly} onChange={(e) => setPicksOnly(e.target.checked)} />
          Picks only
        </label>
      </div>
      {shown.length === 0 ? (
        <p className={styles.hint}>{alerts.length === 0 ? 'No alerts for this session.' : 'No alerts match.'}</p>
      ) : (
        <AlertList alerts={shown} />
      )}
    </>
  )
}

function Record({ record }: { record: TrackRecord | null }) {
  if (record === null) return <Unreadable>The track record could not be read.</Unreadable>
  const e = record.edge
  const share = (p: number | undefined) => (p === undefined ? MISSING : formatShare(p, 0))
  return (
    <>
      <div className={styles.recordHead}>
        <h2>Track record</h2>
        {record.scoredT !== undefined && <span className={styles.caption}>Scored {formatTime(record.scoredT)} IST</span>}
      </div>
      <dl className={styles.metrics}>
        <div><dt>Sessions</dt><dd>{e.sessions}</dd></div>
        <div><dt>Average net per trade</dt><dd>{e.netBpsPerTrade === undefined ? MISSING : formatBps(e.netBpsPerTrade)}</dd></div>
        <div><dt>t</dt><dd>{e.t === undefined ? MISSING : e.t.toFixed(2)}</dd></div>
        <div><dt>Winning sessions</dt><dd>{share(e.winningSessions)}</dd></div>
        <div><dt>Leaders beat</dt><dd>{share(e.buysBeat)}</dd></div>
        <div><dt>Laggards lagged</dt><dd>{share(e.sellsLagged)}</dd></div>
        <div><dt>Model said</dt><dd>{e.said === undefined ? MISSING : formatShare(e.said)}</dd></div>
      </dl>
      {e.sessions < TOO_FEW_SESSIONS && <p className={styles.caption}>Too few sessions to judge yet.</p>}
      {e.bySession.length > 0 && (
        <div className={styles.recordBody}>
          <Suspense fallback={<div className={styles.chart} />}>
            <RecordChart sessions={e.bySession} />
          </Suspense>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption>Every scored session</caption>
              <thead>
                <tr>
                  <th scope="col">Session</th>
                  <th scope="col" className={styles.num}>Net per trade</th>
                  <th scope="col" className={styles.num}>Leaders beat</th>
                  <th scope="col" className={styles.num}>Laggards lagged</th>
                  <th scope="col" className={styles.num}>Model said</th>
                </tr>
              </thead>
              <tbody>
                {[...e.bySession].reverse().map((s) => (
                  <tr key={s.session}>
                    <td><Link to={`/predictions?session=${s.session}`}>{formatSession(s.session)}</Link></td>
                    <td className={styles.num} data-sign={Math.sign(s.netBps)}>{formatBps(s.netBps)}</td>
                    <td className={styles.num}>{formatShare(s.buysBeat, 0)}</td>
                    <td className={styles.num}>{formatShare(s.sellsLagged, 0)}</td>
                    <td className={styles.num}>{formatShare(s.said)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

export function Predictions() {
  const { edge, alerts, record, now } = useLoaderData<typeof predictionsLoader>()
  const { revalidate } = useRevalidator()

  useEffect(() => {
    const timer = setInterval(() => void revalidate(), POLL_MS)
    return () => clearInterval(timer)
  }, [revalidate])

  const mock = Boolean(edge?.mock || record?.mock || alerts?.some((a) => a.mock))
  const picks = new Set([...(edge?.call?.buy ?? []), ...(edge?.call?.sell ?? [])].map((p) => p.symbol))
  return (
    <div className={styles.page}>
      <ShadowHeader title="Predictions" mock={mock} />
      <div className={styles.layout}>
        <section aria-label="Morning Edge" className={styles.edge}>
          {edge === null ? (
            <Unreadable>The lists could not be read; nothing is shown.</Unreadable>
          ) : (
            <>
              <EdgeHeader edge={edge} today={istToday(now)} />
              <ScoreCard edge={edge} record={record} />
              <Lists edge={edge} />
            </>
          )}
        </section>
        <aside aria-label="Alerts" className={styles.rail}>
          <AlertsRail alerts={alerts} picks={picks} />
        </aside>
        <section aria-label="Track record" className={styles.record}>
          <Record record={record} />
        </section>
      </div>
    </div>
  )
}

export function PredictionsError() {
  const { revalidate } = useRevalidator()
  return <ErrorState message="Could not load our models' outputs." onRetry={() => void revalidate()} />
}
