// The Morning Edge's record laid out like a fund's fact sheet (D-124) on one screen (D-131): live or backtest, never both in
// one figure. The growth curve and every month on the left; the days, their spread, the method and the other tools in tabs.

import { Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { Tabs } from '../components/Tabs.tsx'
import type { EdgeHistoryIndex, EdgeHistoryKind } from '../data/contract.ts'
import { saveCsv } from '../export/csv.ts'
import { formatCost, formatPercent, formatQty, formatSession, formatShare, MISSING } from '../format.ts'
import { Method } from '../predictions/History.tsx'
import { useYears } from '../predictions/years.ts'
import { Curve } from './Curve.tsx'
import { Days } from './Days.tsx'
import { dailyCsv, picksCsv } from './results.ts'
import { curveOf, ENOUGH_FOR_RATIO, figuresOf, lastMonths, monthsOf, resultsOf, SPANS, spreadOf, type DayResult, type Figures, type Span } from './stats.ts'
import styles from './Performance.module.css'

const KINDS = [{ value: 'live', label: 'Live' }, { value: 'backtest', label: 'Backtest' }] as const
const WHAT =
  'Before the open, the Morning Edge ranks the 500 most traded stocks by their chance to beat the market today and names the expected outperformers and underperformers.'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// A month this strong, either way, takes the full tint.
const FULL_TINT = 10
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

const dayHref = (session: string) => `/predictions/history?session=${session}`
const sign = (n: number) => Math.sign(n)

function Figure({ label, children, note, tone }: { label: string; children: ReactNode; note: string; tone?: number }) {
  return <div className={screen.figure}><dt>{label}</dt><dd><span data-sign={tone}>{children}</span></dd><dd className={screen.note}>{note}</dd></div>
}

function KeyFigures({ figures: f }: { figures: Figures }) {
  const averages = f.averageWin !== undefined && f.averageLoss !== undefined ? `${formatPercent(f.averageWin)} won, ${formatPercent(f.averageLoss)} lost` : 'a session'
  return (
    <dl className={screen.figures}>
      <Figure label="Average day" tone={sign(f.average)} note={averages}>{formatPercent(f.average)}</Figure>
      <Figure label="Win rate" note={`${formatQty(Math.round(f.winRate * f.sessions))} winning days`}>{formatShare(f.winRate)}</Figure>
      <Figure label="Maximum drawdown" tone={sign(f.maxDrop)} note="from the highest point">{formatPercent(f.maxDrop)}</Figure>
      <Figure label="Sharpe ratio" note={f.sharpe === undefined ? `needs ${ENOUGH_FOR_RATIO} sessions` : 'yearly'}>{f.sharpe === undefined ? MISSING : f.sharpe.toFixed(2)}</Figure>
    </dl>
  )
}

function Months({ days }: { days: DayResult[] }) {
  const rows = monthsOf(days)
  // A month no year has would only push the ones it has off a phone's screen.
  const held = MONTHS.map((name, i) => ({ name, i })).filter(({ i }) => rows.some((r) => r.months[i] !== undefined))
  return (
    <div className={styles.monthsWrap}>
      <table className={styles.months} aria-label="Monthly returns" style={{ ['--months' as string]: held.length }}>
        <thead>
          <tr><th scope="col">Year</th>{held.map(({ name }) => <th key={name} scope="col">{name}</th>)}<th scope="col">Total</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.year}>
              <th scope="row"><Link to={`/predictions/history?year=${row.year}`}>{row.year}</Link></th>
              {held.map(({ name, i }) => {
                const m = row.months[i]
                return (
                  <td key={name} data-sign={m === undefined ? undefined : sign(m)} style={m === undefined ? undefined : { ['--tint' as string]: `${Math.min(1, Math.abs(m) / FULL_TINT) * 34 + 6}%` }}>
                    {m === undefined ? '' : m.toFixed(1)}
                  </td>
                )
              })}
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

function Extremes({ figures }: { figures: Figures }) {
  return (
    <p className={styles.extremes}>
      <span>Best day <Link to={dayHref(figures.best.session)}>{formatSession(figures.best.session)}</Link> <b data-sign={sign(figures.best.net)}>{formatPercent(figures.best.net)}</b></span>
      <span>Worst day <Link to={dayHref(figures.worst.session)}>{formatSession(figures.worst.session)}</Link> <b data-sign={sign(figures.worst.net)}>{formatPercent(figures.worst.net)}</b></span>
    </p>
  )
}

type Tab = 'days' | 'spread' | 'method' | 'tools'
const TABS = [{ value: 'days', label: 'Days' }, { value: 'spread', label: 'Spread' }, { value: 'method', label: 'Method' }, { value: 'tools', label: 'Other tools' }] as const

export function Performance({ index, tools }: { index: EdgeHistoryIndex; tools: ReactNode }) {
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

  const [tab, setTab] = useState<Tab>('days')

  function save(what: 'daily' | 'picks') {
    const rows = every.filter((d) => d.kind === kind && chosen.has(d.session)).sort((a, b) => a.session.localeCompare(b.session))
    saveCsv(`polarbear_morning-edge_${kind}_${what === 'daily' ? 'daily-results' : 'picks'}_${days[0].session}_to_${days.at(-1)!.session}.csv`, what === 'daily' ? dailyCsv(rows) : picksCsv(rows))
  }

  const waiting =
    failed.length > 0 ? (
      <ErrorState message={`Could not load ${failed.map((y) => y.year).join(', ')}, so no figures are shown.`} onRetry={() => setAttempt((n) => n + 1)} />
    ) : !complete ? (
      <Skeleton rows={10} />
    ) : !figures ? (
      <p className={styles.quiet}>No {kind} days yet.</p>
    ) : undefined

  return (
    <div className={screen.screen}>
      <header className={screen.headline} aria-label="Track record">
        <div className={screen.money}>
          <RecordTitle><Segmented label="Record" options={KINDS} value={kind} onChange={setKind} /></RecordTitle>
          {complete && figures && (
            <>
              <p className={screen.big} data-sign={sign(figures.total)} data-move><span>{formatPercent(figures.total)}</span></p>
              <p className={screen.when}>over {formatQty(figures.sessions)} sessions, after charges</p>
            </>
          )}
        </div>
        {complete && figures && <KeyFigures figures={figures} />}
        <div className={screen.controls}>
          <Segmented label="Period" options={SPANS} value={span} onChange={setSpan} />
          <div className={screen.buttons}>
            <Button variant="secondary" disabled={!complete || !figures} onClick={() => save('daily')}><Download {...ICON} />Daily results</Button>
            <Button variant="secondary" disabled={!complete || !figures} onClick={() => save('picks')}><Download {...ICON} />All picks</Button>
          </div>
        </div>
      </header>
      <p className={styles.explain}>
        {kind === 'live'
          ? `The Morning Edge's lists as published before 09:15 each morning, since ${formatSession(index.liveFrom)}.`
          : `The Morning Edge, rebuilt later for the days before ${formatSession(index.liveFrom)}. It was not traded.`}{' '}
        After {formatCost(index.costBps)} of charges a trade, added up, not compounded, without leverage.
        {complete && figures && figures.sessions < ENOUGH_FOR_RATIO && <strong> Too few sessions to judge yet.</strong>}
      </p>
      <div className={`${screen.columns} ${styles.columns}`} data-detail>
        <section aria-label="Performance" className={styles.charts}>
          {waiting || !figures ? (
            <div className={`${screen.panel} ${screen.loading}`}>{waiting}</div>
          ) : (
            <>
              <div className={`${screen.panel} ${styles.growth}`}>
                <h2>Growth</h2>
                <Curve key={`${kind}|${span}`} points={curveOf(days)} label={`Total return ${formatPercent(figures.total)}, largest fall ${formatPercent(figures.maxDrop)}`} />
              </div>
              <div className={`${screen.panel} ${styles.monthly}`}>
                <h2>Monthly returns, %</h2>
                <Months days={days} />
              </div>
            </>
          )}
        </section>
        <section aria-label="Details" className={screen.panel}>
          <div className={screen.panelHead}><Tabs label="Details" tabs={TABS} value={tab} onChange={setTab} /></div>
          {tab === 'days' && !waiting ? (
            <Days key={`${kind}|${span}`} days={days} />
          ) : (
            <div className={`${screen.body} ${styles.body}`}>
              {tab === 'method' ? (
                <>
                  <p className={styles.lead}>{WHAT}</p>
                  <Method index={index} />
                </>
              ) : tab === 'tools' ? tools : waiting || !figures ? null : (
                <>
                  <p className={styles.quiet}>How many days ended at each result.</p>
                  <Spread days={days} />
                  <Extremes figures={figures} />
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export function RecordTitle({ children }: { children?: ReactNode }) {
  return <div className={styles.title}><h1>Track record</h1>{children}</div>
}
