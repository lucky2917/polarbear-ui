// UI-SPEC 7.10 (revision Q): the Track record, in the landing's language. The Morning Edge's record as the history
// keeps it, backtest and live apart and never added together, each year a tile that opens its days, and the method
// in core's own words; then how each other tool has done. Never how a tool is built, where it runs or what it is
// called inside (design section 11).

import { ArrowRight } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'
import { BrainLine } from '../components/AiControls.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { useBrain } from '../data/brain.ts'
import type { EdgeHistoryIndex, EdgeHistoryKind } from '../data/contract.ts'
import { fetchAlertPage, fetchEdgeHistory, fetchTrackRecord } from '../data/models.ts'
import { fetchStrategyLibrary } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatBps, formatQty, formatSession, formatShare, MISSING } from '../format.ts'
import { HISTORY_KINDS } from '../predictions/describe.ts'
import { levelOf } from '../predictions/heatmap.ts'
import { Loaded, Method, Record } from '../predictions/History.tsx'
import { EXAMS } from './facts.ts'
import styles from './TrackRecord.module.css'

const HISTORY = '/predictions/history'
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const HISTORY_TEXTS = { failed: 'Could not load the history.', missing: 'No history yet.', unreadable: 'The history could not be read.' }

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

type Tile = { year: number; kind: EdgeHistoryKind; sessions: number; netBps: number }

/** Each year's days by kind, newest first, live before backtest: the heatmap's bands at a glance, each opening its year. */
function yearTiles(index: EdgeHistoryIndex): Tile[] {
  return [...index.years]
    .sort((a, b) => b.year - a.year)
    .flatMap((y) => (['live', 'backtest'] as const).flatMap((kind) => {
      const { sessions, netBps } = y[kind]
      return sessions > 0 && netBps !== undefined ? [{ year: y.year, kind, sessions, netBps }] : []
    }))
}

function EveryYear({ index }: { index: EdgeHistoryIndex }) {
  const total = index.backtest.sessions + index.live.sessions
  return (
    <section aria-label="Every session" className={styles.entry}>
      <div className={styles.entryHead}>
        <h3 className={styles.entryTitle}>Every session, one square a day</h3>
        <p className={styles.line}>
          {formatQty(total)} sessions in the history, each with its lists, what every stock did and the result after charges.
        </p>
        <Link to={HISTORY} className={styles.more}>See every past day<ArrowRight {...ICON} /></Link>
      </div>
      <ul className={styles.years} aria-label="Each year's average day">
        {yearTiles(index).map((t, i) => (
          <li key={`${t.year}|${t.kind}`} style={{ '--i': i } as CSSProperties}>
            <Link
              to={`${HISTORY}?year=${t.year}`}
              className={styles.year}
              data-kind={t.kind}
              data-sign={Math.sign(t.netBps)}
              data-level={levelOf(t.netBps)}
              aria-label={`${t.year}, ${HISTORY_KINDS[t.kind].label.toLowerCase()}: ${arrow(t.netBps)} ${formatBps(t.netBps)} a day over ${formatQty(t.sessions)} sessions`}
            >
              <span className={styles.yearName}>{t.year}</span>
              <span className={styles.kind}>{HISTORY_KINDS[t.kind].label}</span>
              <span className={styles.yearNet} data-move>{arrow(t.netBps)} {formatBps(t.netBps)}</span>
              <span className={styles.kind}>a day, {formatQty(t.sessions)} sessions</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function MorningEdge() {
  const history = useRequest('edge-history', fetchEdgeHistory)
  return (
    <section aria-label="Morning Edge" className={styles.section}>
      <header className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Morning Edge</h2>
        <p className={styles.line}>
          Before the open, ranks the 500 most traded stocks by their chance to beat the market today and names the likely leaders and
          laggards. Backtest days were rebuilt later; live days are the lists as published.
        </p>
      </header>
      <Loaded request={history} texts={HISTORY_TEXTS}>
        {(index) => (
          <>
            <Record index={index} />
            <EveryYear index={index} />
            <Method index={index} />
          </>
        )}
      </Loaded>
    </section>
  )
}

type ToolProps = { name: string; does: string; children?: ReactNode; fresh?: ReactNode; to?: { href: string; label: string } }

function Tool({ name, does, children, fresh, to }: ToolProps) {
  return (
    <section aria-label={name} className={styles.tool}>
      <div className={styles.toolHead}>
        <h3 className={styles.toolName}>{name}</h3>
        <p className={styles.line}>{does}</p>
        {to && <Link to={to.href} className={styles.more}>{to.label}<ArrowRight {...ICON} /></Link>}
      </div>
      <div className={styles.toolRecord}>
        {children}
        {fresh && <div className={styles.fresh}>{fresh}</div>}
      </div>
    </section>
  )
}

function BigMoves() {
  const record = useRequest('record', fetchTrackRecord)
  const alerts = useRequest('record-alerts', () => fetchAlertPage(null))
  const big = record.data?.bigMove
  const today = alerts.data?.items.filter((a) => a.kind === 'risk').length
  return (
    <Tool
      name="Big-move warnings"
      does="Warns when a stock may make an unusually large move in the next 30 minutes. A warning, never a direction."
      fresh={today === undefined ? undefined : `${formatQty(today)} warnings in today's alerts${alerts.data?.delayedMinutes ? `, ${alerts.data.delayedMinutes} minutes late on your plan` : ''}.`}
    >
      {!record.data ? (
        record.failed ? <p className={styles.line}>The track record could not be read.</p> : <Skeleton rows={2} />
      ) : !big ? (
        <p className={styles.line}>No warnings scored yet.</p>
      ) : (
        <dl className={styles.stats}>
          <Stat label="Warnings scored">{formatQty(big.calls)}</Stat>
          <Stat label="Chance it said">{big.said === undefined ? MISSING : formatShare(big.said)}</Stat>
          <Stat label="Share that happened">{big.happened === undefined ? MISSING : formatShare(big.happened)}</Stat>
        </dl>
      )}
    </Tool>
  )
}

function ResearchDesk() {
  const brain = useBrain()
  return (
    <Tool
      name="Research Desk"
      does="Answers questions about NSE stocks using only figures it checked against the data, and says so when it cannot."
      fresh={<BrainLine status={brain.status} />}
      to={{ href: '/research', label: 'Ask a question' }}
    >
      <dl className={styles.stats}>
        {EXAMS.research.map((e) => <Stat key={e.label} label={e.label}>{e.value}</Stat>)}
      </dl>
      <p className={styles.note}>{EXAMS.research[0].note}. Every figure in every answer is checked against NSE data before you see it.</p>
    </Tool>
  )
}

function StrategyBuilder() {
  const library = useRequest('record-library', fetchStrategyLibrary)
  const l = library.data
  return (
    <Tool
      name="Strategy Builder"
      does="Turns an idea in plain English into a rule and tests it on ten years of NSE with every charge, entered a session late and through every fall of 10% or more."
      fresh={l ? 'Playbook tested from 2016 to 2026 with every Indian charge.' : undefined}
      to={{ href: '/strategies', label: 'Test an idea' }}
    >
      <dl className={styles.stats}>
        {EXAMS.strategy.map((e) => <Stat key={e.label} label={e.label}>{e.value}</Stat>)}
        {l && <Stat label="Classic setups that survive the honest test">{`${formatQty(l.survivors)} of ${formatQty(l.tried)}`}</Stat>}
      </dl>
    </Tool>
  )
}

export function TrackRecord() {
  const history = useRequest('edge-history', fetchEdgeHistory).data
  const index = history?.state === 'ready' ? history.history : undefined
  return (
    <div className={styles.page}>
      <Hero
        label="Track record"
        kicker={<span>Losing days included</span>}
        title="Track record"
        figure={
          index && (
            <HeroFigure
              value={formatQty(index.live.sessions)}
              words={`live Morning Edge sessions since ${formatSession(index.liveFrom)}, each published before the open and scored after charges.`}
            />
          )
        }
        lede="How each tool has done, measured on data it had not seen. Backtest and live results are kept apart and never added together, and a losing day counts the same as a winning one."
      />
      <MorningEdge />
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>The other tools</h2>
        <div className={styles.tools}>
          <BigMoves />
          <ResearchDesk />
          <StrategyBuilder />
          <Tool
            name="Predictions in action"
            does="Each amount trades the Morning Edge picks on paper money every trading day, each order with its reason, and its day after charges shows as it happens, losses included."
            to={{ href: '/predictions/in-action', label: 'Watch the agents' }}
          />
        </div>
      </div>
      <p className={styles.footnote}>AI predictions, not advice. Each figure is the engine's, as measured.</p>
    </div>
  )
}
