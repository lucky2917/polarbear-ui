// Layer 2 from inside: five stages from the exchange to the agents, counted since the paper run started, and one
// contract followed from its raw frame to what an agent decides on it.

import { useState, type ReactNode } from 'react'
import { Chip } from '../components/Chip.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { formatQty, MISSING } from '../format.ts'
import { percent, type AgentView, type BarView, type CandleCheck, type FollowRow, type InsideView } from './legend.ts'
import styles from './Inside.module.css'

const BAR_NAMES: Record<string, string> = { '60': '1-minute', '300': '5-minute', '900': '15-minute', '3600': '1-hour', '86400': 'Daily' }

const count = (v: number | null | undefined) => (v == null ? MISSING : formatQty(v))
const value = (v: number | null | undefined) => (v == null ? MISSING : String(v))
const fixed = (v: number | null | undefined) => (v == null ? MISSING : v.toFixed(2))
const range = (pair: number[] | null | undefined) => (pair ? `${pair[1]}-${pair[0]}` : MISSING)

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// A row whose value is a sentence: the name on its own line, so a long contract name never overlaps it.
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.line}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Stage({ step, title, note, children }: { step: number; title: string; note: string; children: ReactNode }) {
  return (
    <li className={styles.stage}>
      <h4>
        <span className={styles.step}>{step}</span>
        {title}
      </h4>
      <p className={styles.note}>{note}</p>
      <dl className={styles.rows}>{children}</dl>
    </li>
  )
}

function checked(c: CandleCheck): string {
  if (c.error) return `${c.at}: no candles (${c.error})`
  const worst = c.worst_pct == null ? '' : `, widest gap ${c.worst_pct}%`
  const volume = c.volume_ratio == null ? '' : `, our volume ${c.volume_ratio}x theirs`
  return `${c.at}: ${c.aligned ?? MISSING} of ${c.compared ?? MISSING} bars aligned, ${c.exact ?? MISSING} closes to the tick, ${c.missing ?? MISSING} missing${worst}${volume}`
}

const bar = (b: BarView | null) =>
  b ? `${b.start} · open ${b.open} · high ${b.high} · low ${b.low} · close ${b.close} · volume ${count(b.volume)} · from ${b.frames} frames` : MISSING

function measures(f: FollowRow): string {
  const m = f.measures
  return [
    `VWAP ${fixed(m?.vwap)}`,
    `first 15 min ${range(m?.range15)}`,
    `volume ${m?.relative_volume == null ? MISSING : `${m.relative_volume.toFixed(1)}x usual`}`,
    `gap ${percent(m?.gap)}`,
    `N ${f.n == null ? MISSING : f.n.toFixed(2)}`,
    f.chain && `chain forward ${fixed(f.chain.forward)}, ATM IV ${f.chain.atm_iv == null ? MISSING : `${(f.chain.atm_iv * 100).toFixed(1)}%`}, ${f.chain.options} options`,
    f.surface && `IV30 ${f.surface.iv30 == null ? MISSING : `${(f.surface.iv30 * 100).toFixed(1)}%`} (rank ${f.surface.iv_rank == null ? MISSING : f.surface.iv_rank.toFixed(0)})`,
  ].filter(Boolean).join(' · ')
}

function decision(underlying: string, agents: AgentView[]): string {
  const lines = agents.flatMap((a) =>
    (a.paths ?? []).filter((p) => p.markets.includes(underlying)).map((p) => `${a.title}: ${p.status[underlying] || MISSING}`),
  )
  return lines.length ? lines.join(' · ') : 'No agent trades it.'
}

function Follow({ rows, agents }: { rows: FollowRow[]; agents: AgentView[] }) {
  const [picked, setPicked] = useState(rows[0]?.underlying ?? '')
  const f = rows.find((r) => r.underlying === picked) ?? rows[0]
  if (!f) return <p className={styles.note}>No followed contract is in today's instrument list.</p>
  const frame = f.frame
  return (
    <>
      <div className={styles.picker}>
        <Segmented label="Contract to follow" options={rows.map((r) => ({ value: r.underlying, label: r.underlying }))} value={f.underlying} onChange={setPicked} />
      </div>
      <ol className={styles.trace} aria-label={`${f.underlying} from raw frame to decision`}>
        <li>
          <strong>Raw frame</strong>
          <span>
            {frame
              ? `${f.open ? '' : 'Market closed, so this is its last frame. '}${f.symbol ?? f.underlying} · exchange ${frame.exchange}, ours ${frame.got} (${frame.delay_s} s) · last ${frame.last} · bid ${value(frame.bid)} / ask ${value(frame.ask)} · volume today ${count(frame.volume)} · OI ${count(frame.oi)}`
              : 'No frame yet.'}
          </span>
        </li>
        <li>
          <strong>Bar forming</strong>
          <span>{bar(f.forming)}</span>
        </li>
        <li>
          <strong>Last 1-minute bar</strong>
          <span>{bar(f.bar)}</span>
        </li>
        <li>
          <strong>Measures</strong>
          <span>{measures(f)}</span>
        </li>
        <li>
          <strong>Agent</strong>
          <span>{decision(f.underlying, agents)}</span>
        </li>
      </ol>
    </>
  )
}

export function Inside({ view, agents }: { view: InsideView; agents: AgentView[] }) {
  const { in: came, clean, build, read } = view.stages
  const markets = Object.keys(came?.subscribed ?? {})
  const signals = Object.entries(build?.signals ?? {})
  const check = view.check
  const trading = agents.filter((a) => a.trading)
  return (
    <div className={styles.inside}>
      <ol className={styles.stages} aria-label="Data engine stages">
        <Stage step={1} title="In" note="What arrives: the exchange feed and the news sources.">
          <Row label="Market">instruments · frames</Row>
          {markets.map((m) => (
            <Row key={m} label={m}>{`${count(came.subscribed[m])} · ${count(came.frames?.[m] ?? 0)}`}</Row>
          ))}
          <Row label="News sources">{came?.sources ? `${came.sources - came.sources_stale.length} of ${came.sources} answering` : MISSING}</Row>
          <Row label="News items">{count(came?.news)}</Row>
          <Row label="Underlyings with history">{count(came?.seeded)}</Row>
        </Stage>
        <Stage step={2} title="Clean" note="What is held back or not used, and why.">
          <Row label="Resent with an older time">{count(clean?.resent)}</Row>
          <Row label="Failed a check">{count(clean?.bad)}</Row>
          <Row label="Price jumps held now">{count(clean?.held)}</Row>
          <Row label="Jumps dropped">{count(clean?.dropped)}</Row>
          <Row label="No trade this session">{count(clean?.not_traded)}</Row>
          <Row label="Late for their minute">{count(clean?.late)}</Row>
        </Stage>
        <Stage step={3} title="Build" note="What the data engine makes from it: bars, chains, measures, the news read.">
          {Object.entries(build?.bars ?? {}).map(([s, n]) => (
            <Row key={s} label={`${BAR_NAMES[s] ?? `${s} s`} bars`}>{count(n)}</Row>
          ))}
          <Row label="Bars forming now">{count(build?.forming)}</Row>
          <Row label="Option chains, last minute">{count(build?.chains)}</Row>
          <Row label="Options with an IV">{build ? `${count(build.with_iv)} of ${count(build.options)}` : MISSING}</Row>
          <Row label="Daily measures">{count(build?.daily)}</Row>
          <Row label="Intraday measures">{count(build?.intraday)}</Row>
          <Row label="IV surfaces">{count(build?.surfaces)}</Row>
          <Row label="Signals">{signals.length ? signals.map(([n, c]) => `${n} ${c}`).join(', ') : '0'}</Row>
          <Row label="News linked">{read ? `${count(read.linked)} of ${count(read.items)}` : MISSING}</Row>
          <Row label="Material news">{count(read?.material)}</Row>
          <Row label="Read in full">{count(read?.read)}</Row>
          <Row label="With a FinBERT tone">{count(read?.toned)}</Row>
          <Row label="Price reactions measured">{count(read?.reactions)}</Row>
        </Stage>
        <Stage step={4} title="Check against the market" note="Our 1-minute bars against the exchange's own candles from Angel One, every 5 minutes.">
          <div className={styles.verdict}>
            <Chip tone={check.passed === null ? 'muted' : check.passed ? 'up' : 'down'}>{check.passed === null ? 'WAIT' : check.passed ? 'PASS' : 'FAIL'}</Chip>
            <span className={styles.note}>{check.detail}</span>
          </div>
          {check.contracts.map((c) => (
            <Line key={c.symbol} label={c.symbol}>{checked(c)}</Line>
          ))}
        </Stage>
        <Stage step={5} title="Out to the agents" note="What each trading agent reads, and if any input is stale.">
          {trading.length === 0 && <Row label="Agents">No agent trades now.</Row>}
          {trading.flatMap((a) =>
            Object.entries(a.markets ?? {}).map(([u, m]) => (
              <Line key={`${a.id}:${u}`} label={`${a.title}: ${u}`}>{`${m.contract ?? MISSING} at ${m.last ?? MISSING} · ${m.stale.length ? `stale: ${m.stale.join('; ')}` : 'inputs fresh'}`}</Line>
            )),
          )}
        </Stage>
      </ol>
      <h4 className={styles.followTitle}>Follow one contract, from raw frame to decision</h4>
      <Follow rows={view.follow} agents={agents} />
    </div>
  )
}
