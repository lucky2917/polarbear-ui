// UI-SPEC 7.10 (D-124): the Track record. The Morning Edge's record as a fund would show it, backtest and live apart and
// never added together, and the method in core's own words; then how each other tool has done. Never how a tool is
// built, where it runs or what it is called inside (design section 11).

import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrainLine } from '../components/AiControls.tsx'
import { Hero } from '../components/Hero.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { useBrain } from '../data/brain.ts'
import { fetchAlertPage, fetchEdgeHistory, fetchTrackRecord } from '../data/models.ts'
import { fetchStrategyLibrary } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatQty, formatShare, MISSING } from '../format.ts'
import { Loaded, Method } from '../predictions/History.tsx'
import { EXAMS } from './facts.ts'
import { Performance } from './Performance.tsx'
import styles from './TrackRecord.module.css'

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

function MorningEdge() {
  const history = useRequest('edge-history', fetchEdgeHistory)
  return (
    <section aria-label="Morning Edge" className={styles.section}>
      <header className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Morning Edge</h2>
        <p className={styles.line}>
          Before the open, ranks the 500 most traded stocks by their chance to beat the market today and names the expected
          outperformers and underperformers. Backtest days were rebuilt later; live days are the lists as published.
        </p>
      </header>
      <Loaded request={history} texts={HISTORY_TEXTS}>
        {(index) => (
          <>
            <Performance index={index} />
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
  return (
    <div className={styles.page}>
      <Hero
        label="Track record"
        title="Track record"
        lede="Every day the Morning Edge has published, losing days included, with what each tool scored on data it had not seen."
      />
      <MorningEdge />
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>The other tools</h2>
        <div className={styles.tools}>
          <BigMoves />
          <ResearchDesk />
          <StrategyBuilder />
          <Tool
            name="AI agents"
            does="Each amount trades the Morning Edge picks on paper money every trading day, each order with its reason, and its day after charges shows as it happens, losses included."
            to={{ href: '/predictions/in-action', label: 'Watch the agents' }}
          />
        </div>
      </div>
      <p className={styles.footnote}>AI predictions, not advice. Each figure is the engine's, as measured.</p>
    </div>
  )
}
