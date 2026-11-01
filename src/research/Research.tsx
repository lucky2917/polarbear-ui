// UI-SPEC 7.12 Research Desk: a person asks about NSE stocks and polarbear-core's research brain
// answers with figures it checked against its tools' data, or declines and says why. The page shows
// what core sent and writes nothing about the market itself.

import { lazy, Suspense, useId, useState, type FormEvent } from 'react'
import { PlanSheet } from '../billing/Sheets.tsx'
import { BrainLine, DeepThinking, PausedPanel } from '../components/AiControls.tsx'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { StationLog, type Outcome } from '../components/StationLog.tsx'
import { useStreamed } from '../components/useStreamed.ts'
import { useBrain } from '../data/brain.ts'
import type { AskAnswer, AskSource } from '../data/contract.ts'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatCreditRange, formatSession } from '../format.ts'
import { BRAIN_TEXT } from '../strategies/describe.ts'
import forms from '../trading/forms.module.css'
import { answerOutcome, readableTool, sourceDays } from './describe.ts'
import styles from './Research.module.css'

const AnswerChart = lazy(() => import('./AnswerChart.tsx'))

const MAX_QUESTION = 1000
const KEPT_PAIRS = 5

export type Pair = { id: number; question: string; reply: AskAnswer }

function Sources({ sources }: { sources: AskSource[] }) {
  if (sources.length === 0) return null
  return (
    <section aria-label="Sources">
      <h3 className={styles.label}>Sources</h3>
      <ul className={styles.sources}>
        {sources.map((source, i) => (
          <li key={i}>
            <span className={styles.tool}>{readableTool(source.tool)}</span>
            <span>{source.source}</span>
            <span className={styles.days}>{sourceDays(source)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** One answer or decline with its question, sources and data date; shared with the Ask PolarBear drawer. */
export function Reply({ pair: { question, reply } }: { pair: Pair }) {
  return (
    <article className={styles.panel}>
      <h2 className={styles.question}>{question}</h2>
      {reply.answer !== undefined ? (
        <>
          <p className={styles.answer}>{reply.answer}</p>
          {reply.charts.map((chart, i) => (
            <figure key={i} className={styles.figure}>
              <figcaption className={styles.label}>{chart.title}</figcaption>
              <Suspense fallback={<div className={styles.chart} />}>
                <AnswerChart chart={chart} />
              </Suspense>
            </figure>
          ))}
        </>
      ) : (
        <div className={styles.declined}>
          <p className={styles.declinedLead}>No answer shown</p>
          <p>{reply.declined}</p>
          <p className={styles.note}>The desk never shows a figure it could not check against the data.</p>
        </div>
      )}
      <Sources sources={reply.sources} />
      <p className={styles.note}>Data through {formatSession(reply.dataThrough)}</p>
    </article>
  )
}

export function Research() {
  const noteId = useId()
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [deep, setDeep] = useState(false)
  const [locked, setLocked] = useState(false)
  const [pairs, setPairs] = useState<Pair[]>([])
  const wallet = useValue(billing)
  const brain = useBrain()
  const desk = useStreamed<AskAnswer>('/v0/ask', '/v0/ask/resume', BRAIN_TEXT)
  const { run } = desk
  const studying = run?.state === 'running'
  const canThink = wallet?.features.includes('deepThinking') ?? false
  const ready = question.trim() !== ''

  async function keep(reply: Promise<AskAnswer | undefined>, text: string) {
    const answer = await reply
    if (answer) setPairs((kept) => [{ id: Date.now(), question: text, reply: answer }, ...kept].slice(0, KEPT_PAIRS))
    brain.refresh()
  }

  function ask(text: string) {
    setAsked(text)
    void keep(desk.start({ question: text, thinking: deep }), text)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !studying) ask(question.trim())
  }

  const range = wallet && formatCreditRange(deep ? wallet.costs.askThinking : wallet.costs.ask)
  const outcome: Outcome | undefined =
    run?.state === 'done' ? answerOutcome(run.result, run.log) : run?.state === 'paused' ? 'paused' : run?.state === 'failed' ? 'error' : undefined
  const failed = run?.state === 'failed' ? run.failed : undefined

  return (
    <div className={styles.page}>
      {/* First, so the last panel stays the page's last child and fills it; a closed dialog takes no room. */}
      <PlanSheet
        sheet={desk.sheet ?? (locked ? { kind: 'pro', feature: 'deepThinking', message: 'Deep thinking is part of Pro.' } : undefined)}
        onClose={() => {
          desk.closeSheet()
          setLocked(false)
        }}
      />
      <header className={styles.header}>
        <h1>Research Desk</h1>
        <span className={styles.subtitle}>Ask about NSE stocks and get an answer checked against the data.</span>
      </header>
      <form className={styles.ask} aria-label="Question" onSubmit={submit}>
        <BrainLine status={brain.status} />
        <label className={forms.field}>
          <span className={forms.label}>Your question</span>
          <textarea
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
        <p id={noteId} className={styles.note}>
          Answers come only from NSE data its tools can check. The desk never predicts prices, and it says so when the data
          cannot answer.
        </p>
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={!ready || studying}>
            {studying ? 'Studying' : range ? `Ask · usually ${range}` : 'Ask'}
          </Button>
          <DeepThinking on={deep} allowed={canThink} onToggle={() => (canThink ? setDeep((d) => !d) : setLocked(true))} />
        </div>
        {failed && 'reason' in failed && (
          <p className={`${styles.reason} ${forms.error}`} role="alert">
            {failed.reason}
          </p>
        )}
      </form>
      {run && (
        <StationLog log={run.log} outcome={outcome} waiting="Studying the data to answer your question. This can take up to five minutes." />
      )}
      {run?.state === 'paused' && <PausedPanel estimate={run.estimate} onResume={() => void keep(desk.resume(), asked)} />}
      {failed && 'retry' in failed && (
        <div className={styles.panel}>
          <ErrorState message={failed.retry} onRetry={() => ask(asked)} />
        </div>
      )}
      {pairs.map((pair, i) => (
        <div key={pair.id} className={i === 0 && run?.state === 'done' ? styles.reveal : undefined}>
          <Reply pair={pair} />
        </div>
      ))}
      {pairs.length === 0 && !run && (
        <p className={`${styles.panel} ${styles.note}`}>Answers show here, newest first. Nothing is kept after you leave the page.</p>
      )}
    </div>
  )
}
