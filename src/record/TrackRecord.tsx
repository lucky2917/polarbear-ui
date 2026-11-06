// UI-SPEC 7.10 (revision M): the Track record. One card per product with what it does in one plain line, how it
// has done as measured, and how fresh its data is. Never how it is built, where it runs or what it is called
// inside (design section 11): the architecture stays in the docs.

import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BrainLine } from '../components/AiControls.tsx'
import { Chip } from '../components/Chip.tsx'
import { CountUp } from '../components/CountUp.tsx'
import { Polar } from '../components/Polar.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { Sparkline } from '../components/Sparkline.tsx'
import { useBrain } from '../data/brain.ts'
import type { TrackRecord as Record } from '../data/contract.ts'
import { fetchAlertPage, fetchEdge, fetchTrackRecord } from '../data/models.ts'
import { fetchStrategyLibrary } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatBps, formatQty, formatSession, formatShare, MISSING } from '../format.ts'
import predictions from '../predictions/Predictions.module.css'
import { EXAMS } from './facts.ts'
import styles from './TrackRecord.module.css'

const JUDGE_AFTER = 20
const wholeCount = (n: number) => formatQty(Math.round(n))
const signedBps = (n: number) => formatBps(n)

function Card({ name, does, chip, children, fresh }: { name: string; does: string; chip?: ReactNode; children: ReactNode; fresh: ReactNode }) {
  return (
    <section className={styles.card} aria-label={name}>
      <header className={styles.cardHead}>
        <h2 className={styles.name}>{name}</h2>
        {chip}
      </header>
      <p className={styles.does}>{does}</p>
      <div className={styles.record}>{children}</div>
      <div className={styles.fresh}>{fresh}</div>
    </section>
  )
}

function Stat({ label, children, sign }: { label: string; children: ReactNode; sign?: number }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd data-sign={sign}>{children}</dd>
    </div>
  )
}

/** Cumulative net bps by session, the shape of the record, losing days included. */
const cumulative = (record: Record) =>
  record.edge.bySession.reduce<number[]>((sums, s) => [...sums, (sums.at(-1) ?? 0) + s.netBps], [])

function MorningEdge() {
  const record = useRequest('record', fetchTrackRecord)
  const edge = useRequest('record-edge', () => fetchEdge(null))
  const r = record.data
  const sessions = r?.edge.sessions ?? 0
  const last = r?.edge.bySession.at(-1)?.session
  return (
    <Card
      name="Morning Edge"
      does="Before the open, ranks the 500 most traded stocks by their chance to beat the market today and names the likely leaders and laggards."
      chip={<Chip tone="aurora">Predictions</Chip>}
      fresh={edge.data?.call ? `Lists made from NSE data through ${formatSession(edge.data.call.dataThrough)}${last ? `; scored through ${formatSession(last)}` : ''}.` : MISSING}
    >
      {record.failed ? (
        <p className={styles.note}>The track record could not be read.</p>
      ) : !r ? (
        <Skeleton rows={3} />
      ) : (
        <>
          <dl className={styles.stats}>
            <Stat label="Sessions scored"><CountUp value={sessions} format={wholeCount} /></Stat>
            <Stat label="Net a trade after costs" sign={r.edge.netBpsPerTrade === undefined ? undefined : Math.sign(r.edge.netBpsPerTrade)}>
              {r.edge.netBpsPerTrade === undefined ? MISSING : <CountUp value={r.edge.netBpsPerTrade} format={signedBps} />}
            </Stat>
            <Stat label="Winning sessions">{r.edge.winningSessions === undefined ? MISSING : `${formatQty(Math.round(r.edge.winningSessions * sessions))} of ${formatQty(sessions)}`}</Stat>
            <Stat label="Leaders that beat the 500">{r.edge.buysBeat === undefined ? MISSING : formatShare(r.edge.buysBeat)}</Stat>
            <Stat label="Laggards that lagged">{r.edge.sellsLagged === undefined ? MISSING : formatShare(r.edge.sellsLagged)}</Stat>
          </dl>
          {r.edge.bySession.length > 1 && <Sparkline values={cumulative(r)} width={280} height={48} label="Net bps by session, added up" />}
          {sessions < JUDGE_AFTER && <p className={styles.note}>Too few sessions to judge yet.</p>}
        </>
      )}
      <Link to="/predictions/history" className={predictions.more}>See every past day<ArrowRight size={16} strokeWidth={1.5} aria-hidden /></Link>
    </Card>
  )
}

function BigMoves() {
  const record = useRequest('record', fetchTrackRecord)
  const alerts = useRequest('record-alerts', () => fetchAlertPage(null))
  const big = record.data?.bigMove
  const today = alerts.data?.items.filter((a) => a.kind === 'risk').length
  return (
    <Card
      name="Big-move warnings"
      does="Warns when a stock may make an unusually large move in the next 30 minutes. A warning, never a direction."
      chip={<Chip tone="warn">Alerts</Chip>}
      fresh={today === undefined ? MISSING : `${formatQty(today)} warnings in today's alerts${alerts.data?.delayedMinutes ? `, ${alerts.data.delayedMinutes} minutes late on your plan` : ''}.`}
    >
      {!record.data ? (
        record.failed ? <p className={styles.note}>The track record could not be read.</p> : <Skeleton rows={2} />
      ) : !big ? (
        <p className={styles.note}>No warnings scored yet.</p>
      ) : (
        <dl className={styles.stats}>
          <Stat label="Warnings scored">{formatQty(big.calls)}</Stat>
          <Stat label="Chance it said">{big.said === undefined ? MISSING : formatShare(big.said)}</Stat>
          <Stat label="Share that happened">{big.happened === undefined ? MISSING : formatShare(big.happened)}</Stat>
        </dl>
      )}
    </Card>
  )
}

function Research() {
  const brain = useBrain()
  return (
    <Card
      name="Research Desk"
      does="Answers questions about NSE stocks using only figures it checked against the data, and says so when it cannot."
      chip={<Chip tone="aurora">Answers</Chip>}
      fresh={<BrainLine status={brain.status} />}
    >
      <dl className={styles.stats}>
        {EXAMS.research.map((e) => (
          <Stat key={e.label} label={e.label}>{e.value}</Stat>
        ))}
      </dl>
      <p className={styles.note}>{EXAMS.research[0].note}. Every figure in every answer is checked against NSE data before you see it.</p>
    </Card>
  )
}

function Strategies() {
  const library = useRequest('record-library', fetchStrategyLibrary)
  const l = library.data
  return (
    <Card
      name="Strategy Builder"
      does="Turns an idea in plain English into a rule and tests it on ten years of NSE with every charge, entered a session late and through every fall of 10% or more."
      chip={<Chip tone="aurora">Backtests</Chip>}
      fresh={l ? `Playbook tested from 2016 to 2026 with every Indian charge.` : MISSING}
    >
      <dl className={styles.stats}>
        {EXAMS.strategy.map((e) => (
          <Stat key={e.label} label={e.label}>{e.value}</Stat>
        ))}
        {l && <Stat label="Classic setups that survive the honest test">{`${formatQty(l.survivors)} of ${formatQty(l.tried)}`}</Stat>}
      </dl>
    </Card>
  )
}

export function TrackRecord() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Track record</h1>
        <span className={styles.subtitle}>How each tool has done, measured on data it had not seen. Losing days included.</span>
      </header>
      <div className={styles.grid}>
        <MorningEdge />
        <BigMoves />
        <Research />
        <Strategies />
        <section className={`${styles.card} ${styles.soon}`} aria-label="Trading agent">
          <Polar state="idle" size={64} />
          <div>
            <h2 className={styles.name}>Trading agent</h2>
            <p className={styles.does}>Being tested on paper money. It opens once it has a verified track record.</p>
          </div>
        </section>
      </div>
      <p className={styles.footnote}>AI predictions, not advice. Each figure is the engine's, as measured.</p>
    </div>
  )
}
