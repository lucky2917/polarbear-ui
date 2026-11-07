// The live log as an investigation board (redesign plan, section 4), one look for every streamed answer: the Research
// Desk's questions, the strategy draft and backtest, and Trade check. Each of core's real steps lands on the board as a
// card pinned to one thread as it happens, the live one lit, and the figure checks land as a stamp. Nothing is folded
// away once the answer arrives: the board is the record of how it was found. Only the lines core sent are shown
// (UI-SPEC 8a).

import { ShieldCheck } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Polar } from './Polar.tsx'
import { elapsed, HEADS, matchText, polarFor, useTicker, type Outcome } from './StationLog.tsx'
import type { Log } from '../data/steps.ts'
import styles from './Investigation.module.css'

type Props = {
  log: Log | undefined
  outcome?: Outcome
  /** What is being worked on, before the first card lands. */
  waiting: string
  /** The Ask drawer's narrow form of the same board. */
  compact?: boolean
}

export function Investigation({ log, outcome, waiting, compact = false }: Props) {
  const now = useTicker(outcome === undefined)
  const steps = log?.steps ?? []
  const checks = log?.checks ?? []
  const total = log ? (steps.at(-1)?.endedT ?? now) - log.startedT : 0
  return (
    <section className={styles.board} aria-label="Live log" data-outcome={outcome} data-compact={compact || undefined}>
      <div className={styles.head}>
        <Polar state={polarFor(log, outcome, now)} size={compact ? 32 : 44} />
        <p className={styles.status} role="status">
          <span className={styles.work}>{outcome === undefined ? waiting : HEADS[outcome]}</span>
          {log && <span className={styles.clock}>{elapsed(outcome === undefined ? now - log.startedT : total)}</span>}
        </p>
      </div>
      {(steps.length > 0 || checks.length > 0) && (
        <ol className={styles.thread} aria-live="polite">
          {steps.map((step, i) => (
            <li key={step.id} className={styles.card} data-state={step.state} style={{ '--tilt': i % 2 ? 1 : -1 } as CSSProperties}>
              <span className={styles.pin} aria-hidden="true" />
              <span className={styles.label}>
                {step.label}
                {step.state === 'skipped' && <span className={styles.flag}> skipped</span>}
                {step.state === 'failed' && <span className={styles.flag}> failed</span>}
              </span>
              <span className={styles.time}>{step.state === 'skipped' ? '' : elapsed((step.endedT ?? now) - step.startedT)}</span>
              {step.detail && <span className={styles.detail}>{step.detail}</span>}
            </li>
          ))}
          {checks.map((c) => (
            <li key={c.label} className={styles.stamp} data-state={c.passed === c.total ? 'done' : 'short'}>
              <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" className={styles.shield} />
              <span className={styles.label}>{c.label}</span>
              <span className={styles.count}>{matchText(c.passed, c.total)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
