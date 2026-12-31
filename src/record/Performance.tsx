// The Morning Edge's record laid out like a fund's fact sheet (D-124): live or backtest, never both in one figure; the
// growth curve over its drawdown; every month in a table; and how the days are spread.

import { ArrowRight, Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { EdgeHistoryIndex, EdgeHistoryKind } from '../data/contract.ts'
import { saveCsv } from '../export/csv.ts'
import { formatCost, formatPercent, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { useYears } from '../predictions/years.ts'
import { Curve } from './Curve.tsx'
import { dailyCsv, picksCsv } from './results.ts'
import { curveOf, ENOUGH_FOR_RATIO, figuresOf, lastMonths, monthsOf, resultsOf, SPANS, spreadOf, type DayResult, type Span } from './stats.ts'
import styles from './Performance.module.css'

const KINDS = [{ value: 'live', label: 'Live' }, { value: 'backtest', label: 'Backtest' }] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const RECENT = 8
// A month this strong, either way, takes the full tint.
const FULL_TINT = 10
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

const dayHref = (session: string) => `/predictions/history?session=${session}`
const sign = (n: number) => Math.sign(n)

function Figure({ label, children, note, tone }: { label: string; children: ReactNode; note?: ReactNode; tone?: number }) {
  return (
    <div className={styles.figure}>
      <dt>{label}</dt>
      <dd data-sign={tone}>{children}</dd>
      {note && <dd className={styles.figureNote}>{note}</dd>}
    </div>
  )
}

function Months({ days }: { days: DayResult[] }) {
  return (
    <div className={styles.monthsWrap}>
      <table className={styles.months} aria-label="Monthly returns">
        <thead>
          <tr><th scope="col">Year</th>{MONTHS.map((m) => <th key={m} scope="col">{m}</th>)}<th scope="col">Year total</th></tr>
        </thead>
        <tbody>
          {monthsOf(days).map((row) => (
            <tr key={row.year}>
              <th scope="row"><Link to={`/predictions/history?year=${row.year}`}>{row.year}</Link></th>
              {row.months.map((m, i) => (
                <td key={MONTHS[i]} data-sign={m === undefined ? undefined : sign(m)} style={m === undefined ? undefined : { ['--tint' as string]: `${Math.min(1, Math.abs(m) / FULL_TINT) * 34 + 6}%` }}>
                  {m === undefined ? '' : m.toFixed(1)}
                </td>
              ))}
              <td className={styles.total} data-sign={sign(row.total)}>{formatPercent(row.total, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Spread({ days }: { days: DayResult[] }) {
  const bins = spreadOf(days)
  const most = Math.max(1, ...bins.map((b) => b.count))
  return (
    <figure className={styles.spread}>
      <ol aria-label="Days by result">
        {bins.map((b, i) => {
          const name = i === 0 ? `Below ${b.to}%` : i === bins.length - 1 ? `Above ${b.from}%` : `${b.from}% to ${b.to}%`
          return (
            <li key={b.from} data-sign={b.to <= 0 ? -1 : 1} aria-label={`${name}: ${b.count} days`} title={`${name}: ${b.count} days`}>
              <span>{b.count || ''}</span>
              <i style={{ height: `${(b.count / most) * 100}%` }} />
            </li>
          )
        })}
      </ol>
      <figcaption><span>−3% or less</span><span>0%</span><span>+3% or more</span></figcaption>
    </figure>
  )
}

export function Performance({ index }: { index: EdgeHistoryIndex }) {
  const [attempt, setAttempt] = useState(0)
  const answers = useYears(index.updatedAt, index.years.map((y) => y.year).sort((a, b) => b - a), attempt)
  const [kind, setKind] = useState<EdgeHistoryKind>(index.live.sessions > 0 ? 'live' : 'backtest')
  const [span, setSpan] = useState<Span>('all')

  const files = answers.flatMap((y) => (y.result?.state === 'ready' ? [y.result.history] : []))
  const failed = answers.filter((y) => y.failed || (y.result && y.result.state !== 'ready'))
  // A figure over a record with a year missing would be wrong without looking wrong, so it waits for every year.
  const complete = answers.length === index.years.length && failed.length === 0
  const every = files.flatMap((y) => y.days)
  const all = resultsOf(every, kind)
  const days = lastMonths(all, SPANS.find((s) => s.value === span)?.months)
  const figures = figuresOf(days)
  const chosen = new Set(days.map((d) => d.session))

  function save(what: 'daily' | 'picks') {
    const rows = every.filter((d) => d.kind === kind && chosen.has(d.session)).sort((a, b) => a.session.localeCompare(b.session))
    saveCsv(`polarbear_morning-edge_${kind}_${what === 'daily' ? 'daily-results' : 'picks'}_${days[0].session}_to_${days.at(-1)!.session}.csv`, what === 'daily' ? dailyCsv(rows) : picksCsv(rows))
  }

  return (
    <section aria-label="Performance" className={styles.performance}>
      <div className={styles.bar}>
        <Segmented label="Record" options={KINDS} value={kind} onChange={setKind} />
        <Segmented label="Period" options={SPANS} value={span} onChange={setSpan} />
        <div className={styles.downloads}>
          <Button variant="secondary" disabled={!complete || !figures} onClick={() => save('daily')}><Download {...ICON} />Daily results</Button>
          <Button variant="secondary" disabled={!complete || !figures} onClick={() => save('picks')}><Download {...ICON} />All picks</Button>
        </div>
      </div>
      <p className={styles.explain}>
        {kind === 'live'
          ? `Live: the lists as published before 09:15 each morning, since ${formatSession(index.liveFrom)}.`
          : `Backtest: rebuilt later for the days before ${formatSession(index.liveFrom)}. It was not traded.`}{' '}
        Every result is after {formatCost(index.costBps)} of charges a trade. Days are added up, not compounded, and no leverage is included.
      </p>
      {failed.length > 0 ? (
        <ErrorState message={`Could not load ${failed.map((y) => y.year).join(', ')}, so no figures are shown.`} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !complete ? (
        <Skeleton rows={10} />
      ) : !figures ? (
        <p className={styles.explain}>No {kind} days yet.</p>
      ) : (
        <>
          <dl className={styles.figures}>
            <Figure label="Total return" tone={sign(figures.total)} note={`over ${formatQty(figures.sessions)} sessions`}>{formatPercent(figures.total)}</Figure>
            <Figure label="Average day" tone={sign(figures.average)}>{formatPercent(figures.average)}</Figure>
            <Figure label="Win rate" note={`${formatQty(Math.round(figures.winRate * figures.sessions))} winning days`}>{formatShare(figures.winRate)}</Figure>
            <Figure label="Maximum drawdown" tone={sign(figures.maxDrop)}>{formatPercent(figures.maxDrop)}</Figure>
            <Figure label="Sharpe ratio" note={figures.sharpe === undefined ? `needs ${ENOUGH_FOR_RATIO} sessions` : 'yearly, no risk-free rate'}>{figures.sharpe === undefined ? MISSING : figures.sharpe.toFixed(2)}</Figure>
            <Figure label="Average win and loss">{figures.averageWin === undefined ? MISSING : formatPercent(figures.averageWin)}<small> / {figures.averageLoss === undefined ? MISSING : formatPercent(figures.averageLoss)}</small></Figure>
          </dl>
          {figures.sessions < ENOUGH_FOR_RATIO && <p className={styles.few}>Too few sessions to judge yet.</p>}
          <div className={styles.panel}>
            <h3>Growth, after charges</h3>
            <Curve key={`${kind}|${span}`} points={curveOf(days)} label={`Total return ${formatPercent(figures.total)}, largest fall ${formatPercent(figures.maxDrop)}`} />
          </div>
          <div className={styles.panel}>
            <h3>Monthly returns, %</h3>
            <Months days={days} />
          </div>
          <div className={styles.pair}>
            <div className={styles.panel}>
              <h3>How the days are spread</h3>
              <Spread days={days} />
              <p className={styles.extremes}>
                <span>Best day <Link to={dayHref(figures.best.session)}>{formatSession(figures.best.session)}</Link> <b data-sign={sign(figures.best.net)}>{formatPercent(figures.best.net)}</b></span>
                <span>Worst day <Link to={dayHref(figures.worst.session)}>{formatSession(figures.worst.session)}</Link> <b data-sign={sign(figures.worst.net)}>{formatPercent(figures.worst.net)}</b></span>
              </p>
            </div>
            <div className={styles.panel}>
              <h3>Latest sessions</h3>
              <ol className={styles.recent}>
                {days.slice(-RECENT).reverse().map((d) => (
                  <li key={d.session}>
                    <Link to={dayHref(d.session)}>
                      <span>{formatSession(d.session)}</span>
                      <span>{sessionWeekday(d.session)}</span>
                      <b data-sign={sign(d.net)}>{formatPercent(d.net)}</b>
                    </Link>
                  </li>
                ))}
              </ol>
              <Link to="/predictions/history" className={styles.more}>See every past day<ArrowRight {...ICON} /></Link>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
