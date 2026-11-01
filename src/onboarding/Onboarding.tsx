// UI-SPEC 7.17: three skippable questions on the first sign-in, saved to the engine, ending with the free
// credits that are now the person's and one button to the screen they asked for.

import { useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { AuroraField } from '../components/AuroraField.tsx'
import { Button } from '../components/Button.tsx'
import { Polar } from '../components/Polar.tsx'
import { useValue } from '../data/live.ts'
import { billing, saveProfile } from '../data/platform.ts'
import type { MeProfile } from '../data/contract.ts'
import { formatCreditRange, formatCredits, formatQty } from '../format.ts'
import { ClaimCredits } from './ClaimCredits.tsx'
import { firstScreen, NO_ANSWERS, STEPS } from './steps.ts'
import styles from './Onboarding.module.css'

// Long enough to see the choice light up before the next question replaces it.
const ADVANCE_MS = 220

type Phase = { step: number } | { saving: true } | { failed: true } | { claim: true } | { done: true }

/** Free credits that wait for a verified phone: an engine with SMS sends no signup grant until then (contract section 10). */
const waitingForPhone = (history: { reason: string }[] | undefined) => history !== undefined && !history.some((i) => i.reason === 'signup')

export function Onboarding({ onDone }: { onDone: (path: string) => void }) {
  const [answers, setAnswers] = useState<MeProfile>(NO_ANSWERS)
  const [phase, setPhase] = useState<Phase>({ step: 0 })
  const wallet = useValue(billing)

  async function save(final: MeProfile) {
    setPhase({ saving: true })
    try {
      await saveProfile({ ...final, onboarded: true })
      setPhase(waitingForPhone(billing.get()?.history.items) ? { claim: true } : { done: true })
    } catch {
      setPhase({ failed: true })
    }
  }

  function advance(final: MeProfile, step: number) {
    if (step + 1 < STEPS.length) setPhase({ step: step + 1 })
    else void save(final)
  }

  if ('claim' in phase) {
    return (
      <Station>
        <Polar state="listening" size={112} />
        <ClaimCredits credits={wallet?.plans.find((p) => p.id === 'free')?.signupCredits ?? undefined} onDone={() => setPhase({ done: true })} />
      </Station>
    )
  }

  if ('done' in phase || 'failed' in phase || 'saving' in phase) {
    const screen = firstScreen(answers.firstWant)
    const claimed = !waitingForPhone(wallet?.history.items)
    const signup = claimed ? wallet?.plans.find((p) => p.id === 'free')?.signupCredits : undefined
    const costs = wallet?.costs
    return (
      <Station>
        <Polar state={'done' in phase ? 'found' : 'failed' in phase ? 'unsure' : 'thinking'} size={112} />
        {'failed' in phase ? (
          <>
            <h1 className={styles.question}>Could not save your answers.</h1>
            <div className={styles.actions}>
              <Button variant="primary" size={48} onClick={() => void save(answers)}>Try again</Button>
              <Button variant="ghost" size={48} onClick={() => onDone(screen.path)}>Continue anyway</Button>
            </div>
            <p className={styles.line}>Continue anyway, and these questions come back at your next sign-in.</p>
          </>
        ) : (
          <>
            <h1 className={styles.question} aria-live="polite">
              {signup ? `${formatQty(signup)} free credits are yours.` : claimed ? 'Your free credits are in your wallet.' : 'You can claim your free credits from your wallet any time.'}
            </h1>
            {costs && (
              <p className={styles.line}>
                A Research Desk question usually costs {formatCreditRange(costs.ask)} and a backtest {formatCredits(costs.backtest)}
                {costs.firstTradeCheckFree ? ', and your first Trade check is free' : ''}. Every button shows its cost before you press it.
              </p>
            )}
            <div className={styles.actions}>
              <Button variant="primary" size={48} disabled={'saving' in phase} onClick={() => onDone(screen.path)}>Open {screen.name}</Button>
            </div>
          </>
        )}
      </Station>
    )
  }

  const index = phase.step
  const step = STEPS[index]
  const chosen = answers[step.field]

  function choose(value: string, event?: MouseEvent) {
    const next = { ...answers, [step.field]: value } as MeProfile
    setAnswers(next)
    // A click or tap chooses and moves on; arrow keys only choose, and Enter moves on.
    if (event && event.detail > 0) setTimeout(() => advance(next, index), ADVANCE_MS)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    advance(answers, index)
  }

  function skip() {
    const next = { ...answers, [step.field]: null }
    setAnswers(next)
    advance(next, index)
  }

  return (
    <Station>
      <Polar state="listening" size={112} />
      <form className={styles.form} onSubmit={submit} aria-labelledby="onboarding-question">
        <p className={styles.count}>Step {index + 1} of {STEPS.length}</p>
        <h1 id="onboarding-question" className={styles.question}>{step.question}</h1>
        <div role="radiogroup" aria-labelledby="onboarding-question" className={styles.choices} key={step.field}>
          {step.choices.map((c) => (
            <label key={c.value} className={styles.choice}>
              <input
                type="radio"
                name={step.field}
                value={c.value}
                checked={chosen === c.value}
                onChange={() => choose(c.value)}
                onClick={(e) => choose(c.value, e)}
                className={styles.radio}
              />
              <span className={styles.choiceLabel}>{c.label}</span>
              <span className={styles.choiceLine}>{c.line}</span>
            </label>
          ))}
        </div>
        <div className={styles.actions}>
          <Button type="submit" variant="primary" size={40} disabled={chosen === null}>Next</Button>
          {index > 0 && <Button variant="ghost" size={40} onClick={() => setPhase({ step: index - 1 })}>Back</Button>}
          <Button variant="ghost" size={40} onClick={skip}>Skip</Button>
        </div>
      </form>
    </Station>
  )
}

function Station({ children }: { children: ReactNode }) {
  return (
    <div className={styles.station}>
      <AuroraField className={styles.field} />
      <main className={styles.column}>{children}</main>
    </div>
  )
}
