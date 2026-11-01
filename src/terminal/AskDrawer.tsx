// UI-SPEC 7.2a and 8a: the Research Desk inside the cockpit. Polar beside the live log of core's real steps, the
// research engine's status and warm-up (7.12a), the honest cost range on the button, deep thinking for Pro, and a
// pause when credits run out that can be resumed from the same step (contract sections 1, 5, 8 and 10).

import { Lock, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { PlanSheet, sheetFor, type Sheet } from '../billing/Sheets.tsx'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { StationLog, type Outcome } from '../components/StationLog.tsx'
import { brainText, useBrain } from '../data/brain.ts'
import type { AskAnswer } from '../data/contract.ts'
import { useValue } from '../data/live.ts'
import { billing, refreshBilling } from '../data/platform.ts'
import { Paused, postStreamed, type Log } from '../data/steps.ts'
import { formatCreditRange, formatCredits } from '../format.ts'
import { Reply, type Pair } from '../research/Research.tsx'
import { BRAIN_TEXT, describeFailure } from '../strategies/describe.ts'
import forms from '../trading/forms.module.css'
import styles from './AskDrawer.module.css'

const MAX_QUESTION = 1000

/** Questions the research engine can answer from NSE data about the symbol on screen. */
export function suggestions(symbol: string): string[] {
  return [`How did ${symbol} do this year?`, `What was ${symbol}'s lowest close this year, and when?`, `Is ${symbol} on today's Morning Edge lists?`]
}

type Run =
  | { state: 'running'; question: string; log?: Log }
  | { state: 'done'; question: string; log?: Log; pair: Pair; outcome: Outcome }
  | { state: 'paused'; question: string; log?: Log; resume: string; estimate?: number }
  | { state: 'failed'; question: string; log?: Log; message: string; retry: boolean }

type Props = { symbol: string; open: boolean; seed?: string; onClose: () => void }

export function AskDrawer({ symbol, open, seed, onClose }: Props) {
  const box = useRef<HTMLTextAreaElement>(null)
  const noteId = useId()
  const [question, setQuestion] = useState('')
  const [deep, setDeep] = useState(false)
  const [run, setRun] = useState<Run>()
  const [sheet, setSheet] = useState<Sheet>()
  const [seenSeed, setSeenSeed] = useState(seed)
  const wallet = useValue(billing)
  const brain = useBrain()
  const canThink = wallet?.features.includes('deepThinking') ?? false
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

  async function go(text: string, resume?: { id: string; log?: Log }) {
    let latest: Log | undefined = resume?.log
    const onLog = (log: Log) => {
      latest = log
      setRun({ state: 'running', question: text, log })
    }
    setRun({ state: 'running', question: text, log: resume?.log })
    try {
      const reply = resume
        ? await postStreamed<AskAnswer>('/v0/ask/resume', { resume: resume.id }, onLog, resume.log)
        : await postStreamed<AskAnswer>('/v0/ask', { question: text, thinking: deep }, onLog)
      const checks = latest?.checks ?? []
      const fullPass = checks.every((c) => c.passed === c.total)
      setRun({ state: 'done', question: text, log: latest, pair: { id: Date.now(), question: text, reply }, outcome: reply.answer !== undefined && fullPass ? 'found' : 'unsure' })
    } catch (error) {
      if (error instanceof Paused) {
        setRun({ state: 'paused', question: text, log: latest, resume: error.resume, estimate: error.estimate })
        return
      }
      const plan = sheetFor(error)
      if (plan) setSheet(plan)
      const failed = describeFailure(error, BRAIN_TEXT)
      setRun({ state: 'failed', question: text, log: latest, message: 'reason' in failed ? failed.reason : failed.retry, retry: 'retry' in failed })
    } finally {
      void refreshBilling()
      brain.refresh()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (text && !busy) void go(text)
  }

  function toggleDeep() {
    if (!canThink) setSheet({ kind: 'pro', feature: 'deepThinking', message: 'Deep thinking is part of Pro.' })
    else setDeep((d) => !d)
  }

  const range = wallet ? formatCreditRange(deep ? wallet.costs.askThinking : wallet.costs.ask) : undefined
  const outcome: Outcome | undefined = run?.state === 'done' ? run.outcome : run?.state === 'paused' ? 'paused' : run?.state === 'failed' ? 'error' : undefined

  return (
    <aside className={styles.drawer} data-open={open || undefined} aria-label="Ask PolarBear" aria-hidden={!open} inert={!open}>
      <header className={styles.head}>
        <h2 className={styles.title}>Ask PolarBear</h2>
        <button type="button" className={styles.close} aria-label="Close Ask PolarBear" onClick={onClose}>
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </header>
      {brain.status && (
        <p className={styles.brain} data-state={brain.status.state} role="status">
          <span className={styles.dot} aria-hidden="true" />
          {brainText(brain.status)}
        </p>
      )}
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
        <p id={noteId} className={styles.note}>Answers come only from NSE data its tools can check. It never predicts prices.</p>
        <div className={styles.actions}>
          <button type="button" role="switch" aria-checked={deep} className={styles.deep} onClick={toggleDeep} data-locked={!canThink || undefined}>
            <span className={styles.track} aria-hidden="true"><span /></span>
            Deep thinking
            {canThink ? <Chip tone="aurora">Pro</Chip> : <Lock size={12} strokeWidth={2} aria-label="Pro" />}
          </button>
          <Button type="submit" variant="primary" disabled={!question.trim() || busy}>
            {busy ? 'Studying' : range ? `Ask · usually ${range}` : 'Ask'}
          </Button>
        </div>
      </form>
      <div className={styles.results}>
        {run && (
          <StationLog log={run.log} outcome={outcome} waiting="Studying the data" />
        )}
        {run?.state === 'paused' && (
          <div className={styles.paused} role="alert">
            <p>Paused: you are out of credits. Your progress is saved for 24 hours.</p>
            {run.estimate !== undefined && <p className={styles.note}>About {formatCredits(run.estimate)} more would finish it.</p>}
            <div className={styles.pausedActions}>
              <span className={styles.best}>
                <Link to="/pricing" className={styles.upgrade}>Upgrade to Pro</Link>
                <Chip tone="aurora">Best value</Chip>
              </span>
              <Link to="/pricing" className={styles.link}>Add credits</Link>
              <Button variant="secondary" onClick={() => void go(run.question, { id: run.resume, log: run.log })}>Resume</Button>
            </div>
          </div>
        )}
        {run?.state === 'failed' && (run.retry ? (
          <ErrorState message={run.message} onRetry={() => void go(run.question)} />
        ) : (
          <p className={`${styles.note} ${forms.error}`} role="alert">{run.message}</p>
        ))}
        {run?.state === 'done' && (
          <div className={styles.reveal}>
            <Reply pair={run.pair} />
          </div>
        )}
        {!run && <p className={styles.empty}>Ask about {symbol} or any NSE stock. Polar shows every step it takes while it works.</p>}
      </div>
      <PlanSheet sheet={sheet} onClose={() => setSheet(undefined)} />
    </aside>
  )
}
