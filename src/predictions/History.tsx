// Every past Morning Edge session on one screen (D-132): the whole record as a calendar or a list on the left, the chosen
// day beside it with its stocks, core's plain report and the market. Backtest and live days are never added together.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { EdgeHistoryDay, EdgeHistoryIndex, EdgeHistoryKind, EdgeHistoryPick, EdgeHistorySummary } from '../data/contract.ts'
import { fetchEdgeHistory, type HistoryResult } from '../data/models.ts'
import { useRequest, type RequestState } from '../data/useRequest.ts'
import { arrow, formatBps, formatCost, formatPercent, formatQty, formatSession, formatShare, MISSING, plainReport, sessionWeekday } from '../format.ts'
import { Days } from '../record/Days.tsx'
import { resultsOf } from '../record/stats.ts'
import { EDGE_LISTS, HISTORY_KINDS, lockedDayLine, sectorName, TOO_FEW_SESSIONS } from './describe.ts'
import { Heatmap } from './Heatmap.tsx'
import { bands } from './heatmap.ts'
import { useYears } from './years.ts'
import { DroppedList, MockNote, SHADOW_NOTE, show, signOf, Unreadable } from './shared.tsx'
import styles from './History.module.css'

const SECTORS_SHOWN = 8

/** `22 Oct 2026, 09:06:20` from the engine's IST `YYYY-MM-DDTHH:MM:SS`. */
const istStamp = (stamp: string) => `${formatSession(stamp.slice(0, 10))}, ${stamp.slice(11)}`

type Texts = { failed: string; missing: string; unreadable: string }

/** The four panel states (UI-SPEC 9.2), then the history once it has been read. */
export function Loaded<T>({ request, texts, children }: { request: RequestState<HistoryResult<T>>; texts: Texts; children: (history: T) => ReactNode }) {
  if (request.failed) return <ErrorState message={texts.failed} onRetry={request.retry} />
  if (!request.data) return <Skeleton rows={4} />
  if (request.data.state === 'missing') return <p className={styles.empty}>{texts.missing}</p>
  if (request.data.state === 'unreadable') return <Unreadable>{texts.unreadable}</Unreadable>
  return children(request.data.history)
}

/** One kind of day's average; the other kind stands beside it, never added to it. */
function KindFigure({ kind, summary: s }: { kind: EdgeHistoryKind; summary: EdgeHistorySummary }) {
  const days = `${formatQty(s.sessions)} day${s.sessions === 1 ? '' : 's'}`
  const note = s.sessions === 0 ? 'no days yet' : s.sessions < TOO_FEW_SESSIONS ? `${days}, too few to judge` : `${days}, ${show(s.winningDays, (w) => formatShare(w, 0))} won`
  return <Figure label={`${HISTORY_KINDS[kind].label}, average day`} tone={signOf(s.netBps)} note={note}>{show(s.netBps, formatBps)}</Figure>
}

export function Method({ index }: { index: EdgeHistoryIndex }) {
  return (
    <section aria-label="How these days were made" className={styles.method}>
      <h3>How these days were made</h3>
      <ul>
        {index.method.map((line, i) => <li key={i}>{plainReport(line)}</li>)}
      </ul>
    </section>
  )
}

function PickTable({ side, picks }: { side: 'buy' | 'sell'; picks: EdgeHistoryPick[] }) {
  return (
    <table className={`${table.table} ${screen.table} ${styles.picks}`} aria-label={EDGE_LISTS[side].title}>
      <thead>
        <tr>
          <th scope="col">Stock</th>
          <th scope="col" data-hide="small">Sector</th>
          <th scope="col" className={table.num}><abbr title="Share of this list's money">Weight</abbr></th>
          <th scope="col" className={table.num}><abbr title="From NSE's official open to its close">Move</abbr></th>
          <th scope="col" className={table.num}><abbr title="Move less the average of the ranked stocks">vs average</abbr></th>
        </tr>
      </thead>
      <tbody>
        {picks.map((pick, i) => (
          <tr key={pick.symbol}>
            <td><span className={styles.rank}>{i + 1}</span><Link to={`/predictions/${encodeURIComponent(pick.symbol)}`} className={screen.pick}>{pick.symbol}</Link></td>
            <td data-hide="small" className={styles.quiet}>{sectorName(pick.sector) ?? MISSING}</td>
            <td className={table.num}>{pick.weight === undefined ? MISSING : formatShare(pick.weight)}</td>
            <td className={table.num} data-sign={Math.sign(pick.movePct)} data-move>{arrow(pick.movePct)} {formatPercent(pick.movePct)}</td>
            <td className={table.num} data-sign={Math.sign(pick.vsAveragePct)}>{formatPercent(pick.vsAveragePct)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Market({ market }: { market: EdgeHistoryDay['market'] }) {
  const sectors = Object.entries(market.sectors)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, SECTORS_SHOWN)
  const widest = Math.max(...sectors.map(([, move]) => Math.abs(move)), 0.01)
  return (
    <section aria-label="The market that day" className={styles.market}>
      <dl className={styles.facts}>
        <div><dt>NIFTY 50</dt><dd data-sign={signOf(market.niftyPct)}>{show(market.niftyPct, formatPercent)}</dd></div>
        <div><dt>Average of {formatQty(market.stocks)} stocks</dt><dd data-sign={Math.sign(market.averagePct)}>{formatPercent(market.averagePct)}</dd></div>
      </dl>
      <h3>Sectors that moved most</h3>
      <ul className={styles.sectors}>
        {sectors.map(([name, move]) => (
          <li key={name}>
            <span>{sectorName(name)}</span>
            <i aria-hidden="true"><b data-sign={Math.sign(move)} style={{ width: `${(Math.abs(move) / widest) * 50}%` }} /></i>
            <span data-sign={Math.sign(move)}>{formatPercent(move)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.quiet}>From the open to the close.</p>
    </section>
  )
}

function Report({ day, locked }: { day: EdgeHistoryDay; locked: boolean }) {
  return (
    <section aria-label="Report" className={styles.report}>
      {day.report.length === 0 && locked ? (
        <ProLock what="What went right and wrong that day" detail="Pro shows the day's report in plain words." />
      ) : (
        <ol>{day.report.map((line, i) => <li key={i}>{plainReport(line)}</li>)}</ol>
      )}
      <p className={styles.quiet}>
        {/* A live day's model is an internal id, which member screens never show (D-86); a backtest day's says what it learned from. */}
        {day.kind === 'backtest' && day.model && <>Model: {day.model}. </>}
        {day.madeAt && <>Published {istStamp(day.madeAt)} IST. </>}
        A list scores when its stocks did as named: the outperformers above the average of the {formatQty(day.market.stocks)} ranked
        stocks, the underperformers below it. The day before charges is the mean of the two.
      </p>
      {day.dropped.length > 0 && <DroppedList dropped={day.dropped} />}
    </section>
  )
}

type DayTab = 'report' | 'buy' | 'sell' | 'market'

function Day({ day, costBps }: { day: EdgeHistoryDay; costBps: number }) {
  const [tab, setTab] = useState<DayTab>('buy')
  const lockedBuy = day.lockedBuy ?? 0
  const lockedSell = day.lockedSell ?? 0
  const locked = lockedBuy + lockedSell > 0
  return (
    <article aria-label={`${sessionWeekday(day.session)} ${formatSession(day.session)}`} className={screen.panel}>
      <header className={styles.dayHead}>
        <div>
          <h2>{sessionWeekday(day.session)} {formatSession(day.session)} <Chip tone={HISTORY_KINDS[day.kind].tone}>{HISTORY_KINDS[day.kind].label}</Chip></h2>
          <p><strong data-sign={Math.sign(day.netBps)}>{arrow(day.netBps)} {formatBps(day.netBps)}</strong> that day, after charges</p>
        </div>
        <dl className={styles.facts}>
          <div><dt>Before charges</dt><dd data-sign={Math.sign(day.grossBps)}>{formatBps(day.grossBps)}</dd></div>
          <div><dt>Charges</dt><dd>{formatCost(costBps)}</dd></div>
          <div><dt>{EDGE_LISTS.buy.title}</dt><dd data-sign={Math.sign(day.buySideBps)}>{formatBps(day.buySideBps)}</dd></div>
          <div><dt>{EDGE_LISTS.sell.title}</dt><dd data-sign={Math.sign(day.sellSideBps)}>{formatBps(day.sellSideBps)}</dd></div>
        </dl>
      </header>
      <div className={screen.panelHead}>
        <Tabs
          label="That day"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'buy', label: EDGE_LISTS.buy.title, count: day.buy.length + lockedBuy },
            { value: 'sell', label: EDGE_LISTS.sell.title, count: day.sell.length + lockedSell },
            { value: 'report', label: 'Report' },
            { value: 'market', label: 'Market' },
          ]}
        />
      </div>
      <div key={`${day.session}|${tab}`} className={screen.body} tabIndex={0}>
        {(tab === 'buy' || tab === 'sell') && (
          <>
            <PickTable side={tab} picks={day[tab]} />
            {locked && <ProLock what={lockedDayLine(lockedBuy, lockedSell)} detail="Pro shows every pick on both lists, with its sector and its share of the money." />}
          </>
        )}
        {tab === 'report' && <Report day={day} locked={locked} />}
        {tab === 'market' && <Market market={day.market} />}
      </div>
    </article>
  )
}

type View = 'calendar' | 'list' | 'method'
const VIEWS = [{ value: 'calendar', label: 'Calendar' }, { value: 'list', label: 'List' }, { value: 'method', label: 'Method' }] as const

/** The record's days, every year at once as a calendar, or one year or all of them as a list. */
function Sessions({ index, days, year: asked, chosen, waiting, children }: { index: EdgeHistoryIndex; days: EdgeHistoryDay[]; year?: string; chosen?: string; waiting: boolean; children: ReactNode }) {
  const [view, setView] = useState<View>(asked ? 'list' : 'calendar')
  const [year, setYear] = useState(asked ?? '')
  const inYear = year === '' ? days : days.filter((d) => d.session.startsWith(year))
  const [wanted, setWanted] = useState<EdgeHistoryKind>('live')
  const kind = inYear.some((d) => d.kind === wanted) ? wanted : wanted === 'live' ? 'backtest' : 'live'
  const all = useMemo(() => bands(days), [days])
  const listed = useMemo(() => resultsOf(inYear, kind), [inYear, kind])
  const years = index.years.map((y) => String(y.year)).sort().reverse()
  return (
    <section aria-label="Every session" className={screen.panel}>
      <div className={screen.panelHead}><Tabs label="Every session" tabs={VIEWS} value={view} onChange={setView} /></div>
      {children}
      {view === 'calendar' && (
        <div className={`${screen.body} ${styles.calendar}`}>
          {all.length > 0 && <Heatmap key={days.length} bands={all} chosen={chosen} />}
          {waiting && <Skeleton rows={2} />}
        </div>
      )}
      {view === 'list' && (
        <Days days={listed} chosen={chosen} none={year !== '' && !years.includes(year) ? `No history for ${year}.` : undefined}>
          <select aria-label="Year" className={screen.select} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">Every year</option>
            {year !== '' && !years.includes(year) && <option value={year}>{year}</option>}
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select aria-label="Kind of day" className={screen.select} value={kind} onChange={(e) => setWanted(e.target.value as EdgeHistoryKind)}>
            {(['live', 'backtest'] as const).map((k) => <option key={k} value={k} disabled={!inYear.some((d) => d.kind === k)}>{HISTORY_KINDS[k].label}</option>)}
          </select>
        </Days>
      )}
      {view === 'method' && <div className={screen.body}><Method index={index} /></div>}
    </section>
  )
}

function Record({ index }: { index: EdgeHistoryIndex }) {
  const [params] = useSearchParams()
  const session = params.get('session')
  const [attempt, setAttempt] = useState(0)
  const answers = useYears(index.updatedAt, index.years.map((y) => y.year).sort((a, b) => b - a), attempt)
  const ready = useMemo(() => answers.flatMap((y) => (y.result?.state === 'ready' ? [y.result.history] : [])), [answers])
  const days = useMemo(() => ready.flatMap((y) => y.days), [ready])
  const failed = answers.filter((y) => y.failed || (y.result && y.result.state !== 'ready'))
  const waiting = answers.length < index.years.length
  // Without a day asked for, the newest one is open, once no later year can still arrive.
  const latest = waiting ? undefined : days.reduce<EdgeHistoryDay | undefined>((a, d) => (!a || d.session > a.session ? d : a), undefined)
  const day = session ? days.find((d) => d.session === session) : latest
  const costBps = ready.find((y) => day?.session.startsWith(String(y.year)))?.costBps ?? index.costBps
  const beside = useRef<HTMLDivElement>(null)
  const opened = session && day?.session
  // On a phone the day sits under the whole record, so opening one brings it into view.
  useEffect(() => {
    if (opened && matchMedia('(max-width: 1023px)').matches) beside.current?.scrollIntoView({ block: 'start' })
  }, [opened])
  return (
    <div className={`${screen.columns} ${styles.columns}`} data-detail="">
      <Sessions key={params.get('year')} index={index} days={days} year={params.get('year') ?? undefined} chosen={day?.session} waiting={waiting}>
        {failed.length > 0 && <ErrorState message={`Could not load ${failed.map((y) => y.year).join(', ')}.`} onRetry={() => setAttempt((n) => n + 1)} />}
      </Sessions>
      <div ref={beside} className={screen.detail}>
        {day ? <Day day={day} costBps={costBps} /> : (
          <div className={screen.panel}>
            {waiting ? <Skeleton rows={8} /> : <p className={styles.empty}>{session ? `The history has no session on ${session}.` : 'No sessions yet.'}</p>}
          </div>
        )}
      </div>
    </div>
  )
}

export function EdgeHistory() {
  const request = useRequest('edge-history', fetchEdgeHistory)
  const index = request.data?.state === 'ready' ? request.data.history : undefined
  return (
    <div className={screen.screen}>
      <Hero
        label="Daily results"
        kicker={<Chip tone="warn">Signals only</Chip>}
        title="Daily results"
        figure={index && <HeroFigure value={formatQty(index.backtest.sessions + index.live.sessions)} words={`sessions${index.years.length ? ` since ${Math.min(...index.years.map((y) => y.year))}` : ''}, each after charges`} />}
        figures={index && (
          <>
            <KindFigure kind="live" summary={index.live} />
            <KindFigure kind="backtest" summary={index.backtest} />
            <Figure label="Charges" note="taken off every trade">{formatCost(index.costBps)}</Figure>
          </>
        )}
        lede={
          <>
            {index && <>Live lists were published before 09:15, from {formatSession(index.liveFrom)}; earlier days are a backtest. The two are never added together. </>}
            {SHADOW_NOTE}
          </>
        }
      >
        {index?.mock && <MockNote />}
      </Hero>
      <Loaded request={request} texts={{ failed: 'Could not load the history.', missing: 'No history yet.', unreadable: 'The history could not be read.' }}>
        {(history) => <Record index={history} />}
      </Loaded>
    </div>
  )
}
