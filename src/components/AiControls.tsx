// The controls every screen that asks the research engine shares (UI-SPEC 7.12a, 8b): its status line, the
// Pro-only deep thinking switch, and what to do when a question pauses for credits.

import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { brainText, type BrainStatus } from '../data/brain.ts'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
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

type DeepProps = { on: boolean; allowed: boolean; onToggle: () => void; disabled?: boolean; taste?: boolean }

/** Locked on a free plan, where pressing it explains Pro instead (contract section 8); `taste` is a free plan's first question. */
export function DeepThinking({ on, allowed, onToggle, disabled, taste }: DeepProps) {
  return (
    <button type="button" role="switch" aria-checked={on} className={styles.deep} onClick={onToggle} data-locked={!allowed || undefined} disabled={disabled}>
      <span className={styles.track} aria-hidden="true"><span /></span>
      Deep thinking
      {taste ? <Chip tone="aurora">First question</Chip> : allowed ? <Chip tone="aurora">Pro</Chip> : <Lock size={12} strokeWidth={2} aria-label="Pro" />}
    </button>
  )
}

/** A free plan's first question thinks deeply once, charged as usual; the engine says whether that is left (contract section 9). */
export const TASTE_NOTE = 'Your first question thinks deeply, once. After that, deep thinking is part of Pro.'

/**
 * Deep thinking on a Research Desk question as the plan allows it: Pro switches it, a free plan's first question has it on
 * (`firstQuestionDeep`), and otherwise pressing it explains Pro in a sheet.
 */
export function useDeepThinking() {
  const wallet = useValue(billing)
  const pro = wallet?.features.includes('deepThinking') ?? false
  const taste = !pro && (wallet?.costs.firstQuestionDeep ?? false)
  const [chosen, setChosen] = useState<boolean>()
  const [locked, setLocked] = useState(false)
  const on = (pro || taste) && (chosen ?? taste)
  return {
    on,
    allowed: pro || taste,
    taste,
    toggle: () => (pro || taste ? setChosen(!on) : setLocked(true)),
    sheet: locked ? ({ kind: 'pro', feature: 'deepThinking', message: 'Deep thinking is part of Pro.' } as const) : undefined,
    closeSheet: () => setLocked(false),
  }
}

/** Contract section 10: a question that ran out of credits is saved for 24 hours and can carry on. */
export function PausedPanel({ onResume }: { onResume: () => void }) {
  return (
    <div className={styles.paused} role="alert">
      <p>Paused: you are out of credits. Your progress is saved for 24 hours.</p>
      <p className={styles.note}>Add credits, then press Resume to finish it.</p>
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
