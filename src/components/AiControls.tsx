// The controls every screen that asks the research engine shares (UI-SPEC 7.12a, 8b): its status line, the
// Pro-only deep thinking switch, and what to do when a question pauses for credits.

import { Lock } from 'lucide-react'
import { Link } from 'react-router'
import { brainText, type BrainStatus } from '../data/brain.ts'
import { formatCredits } from '../format.ts'
import { Button } from './Button.tsx'
import { Chip } from './Chip.tsx'
import styles from './AiControls.module.css'

export function BrainLine({ status }: { status?: BrainStatus }) {
  if (!status) return null
  return (
    <p className={styles.brain} data-state={status.state} role="status">
      <span className={styles.dot} aria-hidden="true" />
      {brainText(status)}
    </p>
  )
}

type DeepProps = { on: boolean; allowed: boolean; onToggle: () => void; disabled?: boolean }

/** Locked on a free plan, where pressing it explains Pro instead (contract section 8). */
export function DeepThinking({ on, allowed, onToggle, disabled }: DeepProps) {
  return (
    <button type="button" role="switch" aria-checked={on} className={styles.deep} onClick={onToggle} data-locked={!allowed || undefined} disabled={disabled}>
      <span className={styles.track} aria-hidden="true"><span /></span>
      Deep thinking
      {allowed ? <Chip tone="aurora">Pro</Chip> : <Lock size={12} strokeWidth={2} aria-label="Pro" />}
    </button>
  )
}

/** Contract section 10: a question that ran out of credits is saved for 24 hours and can carry on. */
export function PausedPanel({ estimate, onResume }: { estimate?: number; onResume: () => void }) {
  return (
    <div className={styles.paused} role="alert">
      <p>Paused: you are out of credits. Your progress is saved for 24 hours.</p>
      {estimate !== undefined && <p className={styles.note}>About {formatCredits(estimate)} more would finish it.</p>}
      <div className={styles.actions}>
        <span className={styles.best}>
          <Link to="/pricing" className={styles.upgrade}>Upgrade to Pro</Link>
          <Chip tone="aurora">Best value</Chip>
        </span>
        <Link to="/pricing" className={styles.link}>Add credits</Link>
        <Button variant="secondary" onClick={onResume}>Resume</Button>
      </div>
    </div>
  )
}
