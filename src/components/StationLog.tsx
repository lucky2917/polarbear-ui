// UI-SPEC 8a: the live log beside Polar. It renders only the lines core sent: the live line pulses, finished
// lines tick with their detail, failed lines say so plainly, skipped lines are muted, and checks show their
// counts. When the answer arrives the log folds into one line and Polar nods, tilts or looks down.

import { Check, CircleSlash, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Log, Step } from '../data/steps.ts'
import { formatCredits } from '../format.ts'
import { Polar, type PolarState } from './Polar.tsx'
import styles from './StationLog.module.css'

// A real step this long (the research engine waking) gets Polar's calm waiting pose.
const LONG_STEP_MS = 10_000
const TICK_MS = 100

/** The time now, ten times a second while `running`, so the live line's clock moves smoothly. */
function useTicker(running: boolean): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [running])
  return now
}

export type Outcome = 'found' | 'unsure' | 'error' | 'paused'

const HEADS: Record<Outcome, string> = { found: 'Done', unsure: 'Done', error: 'Stopped', paused: 'Paused' }

/** `12.4 s`, `1 min 15 s`: elapsed time as the log shows it. */
export function elapsed(ms: number): string {
  if (ms < 60_000) return `${(Math.max(0, ms) / 1000).toFixed(1)} s`
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)} min ${s % 60} s`
}

/** "4 of 4 match". */
export const matchText = (passed: number, total: number) => `${passed} of ${total} match`

/** Polar's state for the log: thinking while it runs, waiting through a long step, then the outcome. */
export function polarFor(log: Log | undefined, outcome: Outcome | undefined, now: number): PolarState {
  if (outcome === 'paused') return 'waiting'
  if (outcome) return outcome
  const live = log?.steps.find((s) => s.state === 'running')
  if (live && now - live.startedT > LONG_STEP_MS) return 'waiting'
  return 'thinking'
}

function StepRow({ step, now }: { step: Step; now: number }) {
  const Icon = step.state === 'done' ? Check : step.state === 'failed' ? X : step.state === 'skipped' ? CircleSlash : undefined
  const took = (step.endedT ?? now) - step.startedT
  return (
    <li className={styles.step} data-state={step.state}>
      <span className={styles.mark} aria-hidden="true">{Icon ? <Icon size={12} strokeWidth={2} /> : <span className={styles.pulse} />}</span>
      <span className={styles.label}>
        {step.label}
        {step.state === 'skipped' && <span className={styles.skipped}> skipped</span>}
        {step.state === 'failed' && <span className={styles.failed}> failed</span>}
      </span>
      <span className={styles.time}>{step.state === 'skipped' ? '' : elapsed(took)}</span>
      {step.detail && <span className={styles.detail}>{step.detail}</span>}
    </li>
  )
}

type Props = {
  log: Log | undefined
  /** Set when the answer, the refusal or the failure has arrived. */
  outcome?: Outcome
  /** What is being worked on, shown before the first line arrives. */
  waiting: string
  /** A replay's own clock (the landing's example); live logs use the real one. */
  at?: number
}

export function StationLog({ log, outcome, waiting, at }: Props) {
  const ticking = useTicker(outcome === undefined && at === undefined)
  const now = at ?? ticking
  const [open, setOpen] = useState(false)
  const steps = log?.steps ?? []
  const live = steps.findIndex((s) => s.state === 'running')
  const total = log ? (log.steps.at(-1)?.endedT ?? now) - log.startedT : 0
  const look = live < 0 ? { x: 1, y: 0 } : { x: 1, y: steps.length > 1 ? (live / (steps.length - 1)) * 1.6 - 0.8 : 0 }
  // A finished answer folds to one line; a failure, a refused step or a pause keeps every line in view, said plainly.
  const folded = (outcome === 'found' || outcome === 'unsure') && !steps.some((s) => s.state === 'failed') && !open
  const checks = log?.checks ?? []

  return (
    <section className={styles.station} aria-label="Live log" data-outcome={outcome}>
      <Polar state={polarFor(log, outcome, now)} size={64} look={look} className={styles.polar} />
      <div className={styles.body}>
        <p className={styles.head} role="status">
          <span className={styles.work}>{outcome === undefined ? waiting : HEADS[outcome]}</span>
          <span className={styles.meta}>
            {log?.spent !== undefined && <span>{outcome === undefined || outcome === 'paused' ? 'Spent so far' : 'Spent'}: {formatCredits(log.spent)}</span>}
            {log && <span className={styles.clock}>{elapsed(outcome === undefined ? now - log.startedT : total)}</span>}
          </span>
        </p>
        {folded ? (
          <button type="button" className={styles.summary} onClick={() => setOpen(true)}>
            {steps.length} {steps.length === 1 ? 'step' : 'steps'}
            {checks.map((c) => ` · ${matchText(c.passed, c.total)}`).join('')}
            <span className={styles.more}>Show the log</span>
          </button>
        ) : (
          <ol className={styles.steps} aria-live="polite">
            {steps.map((s) => <StepRow key={s.id} step={s} now={now} />)}
            {checks.map((c) => (
              <li key={c.label} className={styles.step} data-state={c.passed === c.total ? 'done' : 'short'}>
                <span className={styles.mark} aria-hidden="true"><ShieldCheck size={12} strokeWidth={2} /></span>
                <span className={styles.label}>{c.label}</span>
                <span className={styles.count}>{matchText(c.passed, c.total)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
