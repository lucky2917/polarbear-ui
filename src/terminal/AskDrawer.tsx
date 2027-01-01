// UI-SPEC 7.2a and 8a: the Research Desk inside the cockpit. The mark beside the live log of core's real steps, the
// research engine's status and warm-up (7.12a), deep thinking for Pro, and a pause when credits run out that can be
// resumed from the same step (contract sections 1, 5, 8 and 10).

import { X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from 'react'
import { PlanSheet } from '../billing/Sheets.tsx'
import { BrainLine, DeepThinking, PausedPanel, TASTE_NOTE, useDeepThinking } from '../components/AiControls.tsx'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { useStreamed } from '../components/useStreamed.ts'
import { useBrain } from '../data/brain.ts'
import type { AskAnswer } from '../data/contract.ts'
import { Case } from '../research/Research.tsx'
import { BRAIN_TEXT } from '../strategies/describe.ts'
import forms from '../trading/forms.module.css'
import styles from './AskDrawer.module.css'

const MAX_QUESTION = 1000

/** Questions the research engine can answer from NSE data about the symbol on screen. */
export function suggestions(symbol: string): string[] {
  return [`How did ${symbol} do this year?`, `What was ${symbol}'s lowest close this year, and when?`, `Is ${symbol} on today's Morning Edge lists?`]
}

/** A question typed in the cockpit's Ask bar, asked as soon as the drawer opens; `n` counts each ask. */
export type AskStart = { question: string; n: number }

type Props = { symbol: string; open: boolean; seed?: string; start?: AskStart; onClose: () => void }

export function AskDrawer({ symbol, open, seed, start, onClose }: Props) {
  const box = useRef<HTMLTextAreaElement>(null)
  const noteId = useId()
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [seenSeed, setSeenSeed] = useState(seed)
  const deep = useDeepThinking()
  const brain = useBrain()
  const ask = useStreamed<AskAnswer>('/v0/ask', '/v0/ask/resume', BRAIN_TEXT)
  const { run } = ask
  const busy = run?.state === 'running'

  if (seed !== seenSeed) {
    setSeenSeed(seed)
    if (seed) setQuestion(seed)
  }

  useEffect(() => {
    if (open) box.current?.focus()
  }, [open, seed])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function go(text: string) {
    setAsked(text)
    await ask.start({ question: text, thinking: deep.on })
    brain.refresh()
  }

  const startAsked = useEffectEvent((question: string) => {
    setQuestion(question)
    if (!busy) void go(question)
  })
  // Each ask from the bar is a new object, so it runs once, as the drawer opens rather than within its render.
  useEffect(() => {
    if (!start) return
    const timer = setTimeout(() => startAsked(start.question))
    return () => clearTimeout(timer)
  }, [start])

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (text && !busy) void go(text)
  }

  return (
    <aside className={styles.drawer} data-open={open || undefined} aria-label="Ask PolarBear" aria-hidden={!open} inert={!open}>
      <header className={styles.head}>
        <h2 className={styles.title}>Ask PolarBear</h2>
        <button type="button" className={styles.close} aria-label="Close Ask PolarBear" onClick={onClose}>
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.brain}><BrainLine status={brain.status} /></div>
      <form className={styles.form} onSubmit={submit} aria-label="Question">
        <div className={styles.suggestions} aria-label={`Suggested questions about ${symbol}`}>
          {suggestions(symbol).map((s) => (
            <button key={s} type="button" className={styles.suggestion} onClick={() => setQuestion(s)} disabled={busy}>{s}</button>
          ))}
        </div>
        <label className={forms.field}>
          <span className={forms.label}>Your question</span>
          <textarea
            ref={box}
            className={`${forms.input} ${styles.box}`}
            value={question}
            maxLength={MAX_QUESTION}
            rows={3}
            aria-describedby={noteId}
            onChange={(e) => {
              setQuestion(e.target.value)
              brain.nudge()
            }}
          />
        </label>
        <p id={noteId} className={styles.note}>Answers come only from NSE data and news articles its tools can check. It never predicts prices.</p>
        <div className={styles.actions}>
          <DeepThinking on={deep.on} allowed={deep.allowed} taste={deep.taste} onToggle={deep.toggle} />
          <Button type="submit" variant="primary" disabled={!question.trim() || busy}>
            {busy ? 'Studying' : 'Ask'}
          </Button>
        </div>
        {deep.taste && <p className={styles.note}>{TASTE_NOTE}</p>}
      </form>
      <div className={styles.results}>
        {run && <Case question={asked} run={run} waiting="Studying the data" compact />}
        {run?.state === 'paused' && <PausedPanel onResume={() => void ask.resume()} />}
        {run?.state === 'failed' && ('retry' in run.failed ? (
          <ErrorState message={run.failed.retry} onRetry={() => void go(asked)} />
        ) : (
          <p className={`${styles.note} ${forms.error}`} role="alert">{run.failed.reason}</p>
        ))}
        {!run && <p className={styles.empty}>Ask about {symbol} or any NSE stock. PolarBear shows every step it takes while it works.</p>}
      </div>
      <PlanSheet
        sheet={ask.sheet ?? deep.sheet}
        onClose={() => {
          ask.closeSheet()
          deep.closeSheet()
        }}
      />
    </aside>
  )
}
