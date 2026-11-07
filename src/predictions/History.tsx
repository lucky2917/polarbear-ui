// Every past Morning Edge session, from core's history as the engine serves it: the lists, what each stock did, the
// day's result after charges and core's plain report. Backtest days and live days are shown apart and never added up.

import { ArrowLeft } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { EdgeHistoryDay, EdgeHistoryExtreme, EdgeHistoryIndex, EdgeHistoryKind, EdgeHistoryPick, EdgeHistorySummary, EdgeHistoryYear } from '../data/contract.ts'
import { fetchEdgeHistory, fetchEdgeHistoryYear, type HistoryResult } from '../data/models.ts'
import { useRequest, type RequestState } from '../data/useRequest.ts'
import { arrow, formatBps, formatPercent, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { EDGE_LISTS, HISTORY_KINDS, lockedDayLine, sectorName, TOO_FEW_SESSIONS } from './describe.ts'
import { Heatmap } from './Heatmap.tsx'
import { bands } from './heatmap.ts'
import { DroppedList, MockNote, SHADOW_NOTE, show, signOf, Unreadable } from './Predictions.tsx'
import analysis from './Analysis.module.css'
import shared from './Predictions.module.css'
import styles from './History.module.css'

const RecordChart = lazy(() => import('./RecordChart.tsx'))

const HISTORY = '/predictions/history'
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const SECTORS_SHOWN = 5

const yearHref = (year: string) => `${HISTORY}?year=${encodeURIComponent(year)}`
const dayHref = (session: string) => `${HISTORY}?session=${session}`
/** `22 Oct 2026, 09:06:20` from the engine's IST `YYYY-MM-DDTHH:MM:SS`. */
const istStamp = (stamp: string) => `${formatSession(stamp.slice(0, 10))}, ${stamp.slice(11)}`
const costText = (costBps: number) => `${costBps.toFixed(2)} bps`

function KindChip({ kind }: { kind: EdgeHistoryKind }) {
  return <Chip tone={HISTORY_KINDS[kind].tone}>{HISTORY_KINDS[kind].label}</Chip>
}

type Texts = { failed: string; missing: string; unreadable: string }

/** The four panel states (UI-SPEC 9.2), then the history once it has been read. */
export function Loaded<T>({ request, texts, children }: { request: RequestState<HistoryResult<T>>; texts: Texts; children: (history: T) => ReactNode }) {
  if (request.failed) return <ErrorState message={texts.failed} onRetry={request.retry} />
  if (!request.data) return <Skeleton rows={4} />
  if (request.data.state === 'missing') return <p className={styles.empty}>{texts.missing}</p>
  if (request.data.state === 'unreadable') return <Unreadable>{texts.unreadable}</Unreadable>
  return children(request.data.history)
}

function Extreme({ day }: { day: EdgeHistoryExtreme | undefined }) {
  if (!day) return MISSING
  return (
    <Link to={dayHref(day.session)} className={styles.extreme}>
      {formatSession(day.session)} <span data-sign={Math.sign(day.netBps)}>{formatBps(day.netBps)}</span>
    </Link>
  )
}

function Stats({ summary }: { summary: EdgeHistorySummary }) {
  return (
    <dl className={shared.scoreFacts}>
      <div><dt>Sessions</dt><dd>{formatQty(summary.sessions)}</dd></div>
      <div><dt>t</dt><dd>{show(summary.t, (t) => t.toFixed(2))}</dd></div>
      <div><dt>Winning days</dt><dd>{show(summary.winningDays, (w) => formatShare(w, 0))}</dd></div>
      <div><dt>Best day</dt><dd><Extreme day={summary.best} /></dd></div>
      <div><dt>Worst day</dt><dd><Extreme day={summary.worst} /></dd></div>
    </dl>
  )
}

type BlockProps = { kind: EdgeHistoryKind; title?: string; line?: string; summary: EdgeHistorySummary }

function Block({ kind, title = HISTORY_KINDS[kind].label, line, summary }: BlockProps) {
  return (
    <section aria-label={title} className={styles.block}>
      <h2 className={styles.blockTitle}>{title}</h2>
      {line && <p className={styles.line}>{line}</p>}
      {summary.sessions > 0 && summary.netBps !== undefined && (
        <HeroFigure value={formatBps(summary.netBps)} sign={Math.sign(summary.netBps)} words="average a day, after charges" />
      )}
      {summary.sessions === 0 ? <p className={styles.line}>No {kind} days yet.</p> : <Stats summary={summary} />}
      {summary.sessions > 0 && summary.sessions < TOO_FEW_SESSIONS && <p className={styles.line}>Too few sessions to judge yet.</p>}
    </section>
  )
}

export function Record({ index }: { index: EdgeHistoryIndex }) {
  const from = formatSession(index.liveFrom)
  return (
    <>
      <div className={styles.blocks}>
        <Block kind="backtest" line={`Rebuilt later, for the days before ${from}.`} summary={index.backtest} />
        <Block kind="live" line={`The lists as published before 09:15 each morning, from ${from}.`} summary={index.live} />
      </div>
      <p className={styles.charges}>
        Every result is after {costText(index.costBps)} of charges a trade. Updated {istStamp(index.updatedAt)} IST.
      </p>
    </>
  )
}

export function Method({ index }: { index: EdgeHistoryIndex }) {
  return (
    <section aria-label="How these days were made" className={`${styles.section} ${styles.method}`}>
      <h3 className={styles.blockTitle}>How these days were made</h3>
      <ul>
        {index.method.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
    </section>
  )
}

function YearDays({ history }: { history: EdgeHistoryYear }) {
  if (history.days.length === 0) return <p className={styles.empty}>No sessions in {history.year} yet.</p>
  const kinds = (['backtest', 'live'] as const).filter((kind) => history[kind].sessions > 0)
  return (
    <>
      <div className={styles.blocks}>
        {kinds.map((kind) => (
          <Block key={kind} kind={kind} title={`${HISTORY_KINDS[kind].label} in ${history.year}`} summary={history[kind]} />
        ))}
      </div>
      <Suspense fallback={<div className={shared.chart} />}>
        <RecordChart sessions={history.days} />
      </Suspense>
      <p className={styles.line}>Each day's result after charges, added up through the year, in bps. Backtest and live days are never added together.</p>
    </>
  )
}

function Years({ years, year }: { years: EdgeHistoryIndex['years']; year: string }) {
  const navigate = useNavigate()
  const options = years.map(({ year: y }) => ({ value: String(y), label: String(y) }))
  return (
    <div className={styles.years}>
      <Segmented label="Year" options={options} value={year} onChange={(y) => navigate(yearHref(y))} />
    </div>
  )
}

function PickTable({ side, picks }: { side: 'buy' | 'sell'; picks: EdgeHistoryPick[] }) {
  return (
    <div className={shared.tableWrap}>
      <table className={shared.table}>
        <caption>{EDGE_LISTS[side].title}</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Symbol</th>
            <th scope="col">Sector</th>
            <th scope="col" className={shared.num}><abbr title="Share of this list's money">Weight</abbr></th>
            <th scope="col" className={shared.num}><abbr title="From NSE's official open to its close">Move</abbr></th>
            <th scope="col" className={shared.num}><abbr title="Move less the average of the ranked stocks">vs average</abbr></th>
          </tr>
        </thead>
        <tbody>
          {picks.map((pick, i) => (
            <tr key={pick.symbol}>
              <td className={shared.rank}>{i + 1}</td>
              <td><Link to={`/predictions/${encodeURIComponent(pick.symbol)}`} className={shared.symbol}>{pick.symbol}</Link></td>
              <td className={shared.sector}>{sectorName(pick.sector) ?? MISSING}</td>
              <td className={shared.num}>{pick.weight === undefined ? MISSING : formatShare(pick.weight)}</td>
              <td className={shared.num} data-sign={Math.sign(pick.movePct)} data-move>{arrow(pick.movePct)} {formatPercent(pick.movePct)}</td>
              <td className={shared.num} data-sign={Math.sign(pick.vsAveragePct)}>{formatPercent(pick.vsAveragePct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Market({ market }: { market: EdgeHistoryDay['market'] }) {
  const sectors = Object.entries(market.sectors)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, SECTORS_SHOWN)
  return (
    <section aria-label="The market that day" className={styles.section}>
      <h3 className={styles.heading}>The market that day</h3>
      <dl className={shared.scoreFacts}>
        <div><dt>NIFTY 50</dt><dd data-sign={signOf(market.niftyPct)}>{show(market.niftyPct, formatPercent)}</dd></div>
        <div><dt>Average of {formatQty(market.stocks)} stocks</dt><dd data-sign={Math.sign(market.averagePct)}>{formatPercent(market.averagePct)}</dd></div>
        {sectors.map(([name, move]) => (
          <div key={name}><dt>{sectorName(name)}</dt><dd data-sign={Math.sign(move)}>{formatPercent(move)}</dd></div>
        ))}
      </dl>
      <p className={styles.line}>From the open to the close; the sectors that moved most.</p>
    </section>
  )
}

function Day({ day, costBps, mock }: { day: EdgeHistoryDay; costBps: number; mock: boolean }) {
  const lockedBuy = day.lockedBuy ?? 0
  const lockedSell = day.lockedSell ?? 0
  const locked = lockedBuy + lockedSell > 0
  return (
    <article aria-label={`${sessionWeekday(day.session)} ${formatSession(day.session)}`} className={styles.day}>
      <Hero
        label="Morning Edge history"
        kicker={
          <>
            <Link to={yearHref(day.session.slice(0, 4))} className={analysis.back}>
              <ArrowLeft {...ICON} />Back to {day.session.slice(0, 4)}
            </Link>
            <Chip tone="warn">Shadow</Chip>
            <KindChip kind={day.kind} />
          </>
        }
        title={`${sessionWeekday(day.session)} ${formatSession(day.session)}`}
        figure={<HeroFigure value={formatBps(day.netBps)} sign={Math.sign(day.netBps)} words="that day, after charges" />}
        lede={
          <>
            {/* A live day's model is an internal id, which member screens never show (D-86); a backtest day's says what it learned from. */}
            {day.kind === 'backtest' && day.model && <>Model: {day.model}. </>}
            {day.madeAt && <>Published {istStamp(day.madeAt)} IST. </>}
            {SHADOW_NOTE}
          </>
        }
      >
        {mock && <MockNote />}
        <dl className={shared.facts}>
          <div><dt>Before charges</dt><dd data-sign={Math.sign(day.grossBps)}>{formatBps(day.grossBps)}</dd></div>
          <div><dt>Charges</dt><dd>{costText(costBps)}</dd></div>
          <div><dt>{EDGE_LISTS.buy.title}</dt><dd data-sign={Math.sign(day.buySideBps)}>{formatBps(day.buySideBps)}</dd></div>
          <div><dt>{EDGE_LISTS.sell.title}</dt><dd data-sign={Math.sign(day.sellSideBps)}>{formatBps(day.sellSideBps)}</dd></div>
        </dl>
        <p className={styles.line}>
          A list scores when its stocks did as named: the leaders above the average of the {formatQty(day.market.stocks)} ranked
          stocks, the laggards below it. The day before charges is the mean of the two.
        </p>
      </Hero>
      <section aria-label="Report" className={styles.section}>
        <h3 className={styles.heading}>What went right and wrong</h3>
        {day.report.length === 0 && locked ? (
          <ProLock what="What went right and wrong that day" detail="Pro shows the day's report in plain words." />
        ) : (
          <ol className={styles.report}>
            {day.report.map((line, i) => <li key={i}>{line}</li>)}
          </ol>
        )}
      </section>
      <div className={styles.pair}>
        <PickTable side="buy" picks={day.buy} />
        <PickTable side="sell" picks={day.sell} />
      </div>
      {locked && (
        <div className={styles.section}>
          <ProLock what={lockedDayLine(lockedBuy, lockedSell)} detail="Pro shows every pick on both lists, with its sector and its share of the money." />
        </div>
      )}
      {day.dropped.length > 0 && <div className={styles.section}><DroppedList dropped={day.dropped} /></div>}
      <Market market={day.market} />
    </article>
  )
}

type YearAnswer = { year: number; result?: HistoryResult<EdgeHistoryYear>; failed?: boolean }
type YearAnswers = { key?: string; list: YearAnswer[] }

/** A year's answer replaces any earlier one for it, so asking again never shows a year twice. */
const answered = (a: YearAnswers, key: string, answer: YearAnswer): YearAnswers => ({
  key,
  list: [...(a.key === key ? a.list.filter((y) => y.year !== answer.year) : []), answer],
})

// Each year's file is large, so one read serves the visit until the record itself is updated; a failure is not kept.
const yearFiles = new Map<string, Promise<HistoryResult<EdgeHistoryYear>>>()

function yearFile(updatedAt: string, year: number): Promise<HistoryResult<EdgeHistoryYear>> {
  const key = `${updatedAt}|${year}`
  const found = yearFiles.get(key)
  if (found) return found
  const file = fetchEdgeHistoryYear(String(year))
  yearFiles.set(key, file)
  file.catch(() => yearFiles.delete(key))
  return file
}

/**
 * Every year's days for the heatmap, asked for together and shown as each one arrives, newest first, so the record
 * fills in year by year rather than all at once after the slowest.
 */
function useYears(updatedAt: string | undefined, years: number[] | undefined, attempt: number): YearAnswer[] {
  const key = updatedAt && years ? `${updatedAt}|${years.join(',')}` : undefined
  const [answers, setAnswers] = useState<YearAnswers>({ list: [] })
  useEffect(() => {
    if (!key) return
    let alive = true
    const [stamp, list] = key.split('|')
    for (const year of list.split(',').map(Number)) {
      yearFile(stamp, year).then(
        (result) => alive && setAnswers((a) => answered(a, key, { year, result })),
        () => alive && setAnswers((a) => answered(a, key, { year, failed: true })),
      )
    }
    return () => {
      alive = false
    }
  }, [key, attempt])
  return answers.key === key ? answers.list : []
}

function EverySession({ index, years, onRetry }: { index: EdgeHistoryIndex; years: YearAnswer[]; onRetry: () => void }) {
  const ready = years.flatMap((y) => (y.result?.state === 'ready' ? [y.result.history] : []))
  const all = useMemo(() => bands(ready.flatMap((y) => y.days)), [ready])
  const failed = years.filter((y) => y.failed || (y.result && y.result.state !== 'ready'))
  const waiting = index.years.length - years.length
  return (
    <section aria-label="Every session" className={styles.section}>
      <div className={styles.daysHead}>
        <h2 className={styles.blockTitle}>Every session</h2>
        <p className={styles.line}>
          One square a day. Backtest and live days sit in rows of their own and are never added together. A square opens its day.
        </p>
      </div>
      {all.length > 0 && <Heatmap bands={all} />}
      {waiting > 0 && <Skeleton rows={2} />}
      {failed.length > 0 && <ErrorState message={`Could not load ${failed.map((y) => y.year).join(', ')}.`} onRetry={onRetry} />}
    </section>
  )
}

export function EdgeHistory() {
  const [params] = useSearchParams()
  const session = params.get('session')
  const index = useRequest('edge-history', fetchEdgeHistory)
  const ready = index.data?.state === 'ready' ? index.data.history : undefined
  const latest = ready?.years.length ? String(Math.max(...ready.years.map((y) => y.year))) : undefined
  const sessionYear = session && /^\d{4}-\d{2}-\d{2}$/.test(session) ? session.slice(0, 4) : undefined
  const year = sessionYear ?? params.get('year') ?? latest
  const [attempt, setAttempt] = useState(0)
  const years = useYears(ready?.updatedAt, session ? undefined : ready?.years.map((y) => y.year).sort((a, b) => b - a), attempt)
  const fromAll = years.find((y) => String(y.year) === year)
  // A day, or a year the record does not list, is read on its own; the record's years come with the heatmap's.
  const alone = Boolean(session) || (index.data !== undefined && !ready?.years.some((y) => String(y.year) === year))
  const single = useRequest(alone && year !== undefined ? `edge-history|${year}` : undefined, () => fetchEdgeHistoryYear(year ?? ''))
  const retryYears = () => setAttempt((n) => n + 1)
  const page: RequestState<HistoryResult<EdgeHistoryYear>> = alone ? single : { data: fromAll?.result, failed: Boolean(fromAll?.failed), retry: retryYears }
  const yearReady = page.data?.state === 'ready' ? page.data.history : undefined
  const yearTexts: Texts = {
    failed: `Could not load ${year}.`,
    missing: `No history for ${year}.`,
    unreadable: `The history for ${year} could not be read.`,
  }
  const top = useRef<HTMLDivElement>(null)
  // The shell keeps its scroll when only the query changes, so a day opened from far down a year would open part way down.
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' })
  }, [session])
  const noSession = <p className={styles.empty}>The history has no session on {session}.</p>
  const mock = Boolean(ready?.mock || yearReady?.mock)
  const first = ready?.years.length ? Math.min(...ready.years.map((y) => y.year)) : undefined
  const opened = session ? yearReady?.days.some((d) => d.session === session) : false
  return (
    <div ref={top} className={shared.page}>
      {session && !opened && (
        <Hero
          label="Morning Edge history"
          kicker={
            <Link to={year ? yearHref(year) : '/predictions'} className={analysis.back}>
              <ArrowLeft {...ICON} />{year ? `Back to ${year}` : 'All predictions'}
            </Link>
          }
          title="Morning Edge history"
          lede={SHADOW_NOTE}
        />
      )}
      {!session && (
        <Hero
          label="Morning Edge history"
          kicker={
            <>
              <Link to="/predictions" className={analysis.back}><ArrowLeft {...ICON} />All predictions</Link>
              <Chip tone="warn">Shadow</Chip>
            </>
          }
          title={first === undefined ? 'Every session, after charges.' : `Every session since ${first}, after charges.`}
          figure={
            ready && (
              <HeroFigure
                value={formatQty(ready.backtest.sessions + ready.live.sessions)}
                words={`sessions: ${formatQty(ready.backtest.sessions)} rebuilt as a backtest and ${formatQty(ready.live.sessions)} published live before the open, never added together.`}
              />
            )
          }
          lede={SHADOW_NOTE}
        >
          {mock && <MockNote />}
        </Hero>
      )}
      {session ? (
        sessionYear ? (
          <Loaded request={page} texts={yearTexts}>
            {(history) => {
              const day = history.days.find((d) => d.session === session)
              return day ? <Day day={day} costBps={history.costBps} mock={mock} /> : noSession
            }}
          </Loaded>
        ) : (
          noSession
        )
      ) : (
        <>
          <section aria-label="Record" className={styles.section}>
            <Loaded request={index} texts={{ failed: 'Could not load the history.', missing: 'No history yet.', unreadable: 'The history could not be read.' }}>
              {(history) => <Record index={history} />}
            </Loaded>
          </section>
          {ready && <EverySession index={ready} years={years} onRetry={retryYears} />}
          {ready && <Method index={ready} />}
          {year !== undefined && (
            <section aria-label="A year in detail" className={styles.section}>
              <div className={styles.daysHead}>
                <h2 className={styles.blockTitle}>A year in detail</h2>
                {ready && ready.years.length > 0 && <Years years={ready.years} year={year} />}
              </div>
              <Loaded request={page} texts={yearTexts}>{(history) => <YearDays history={history} />}</Loaded>
            </section>
          )}
        </>
      )}
    </div>
  )
}
