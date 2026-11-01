// UI-SPEC 7.12 Research Desk: a person asks about NSE stocks and polarbear-core's research brain
// answers with figures it checked against its tools' data, or declines and says why. The page shows
// what core sent and writes nothing about the market itself.

import { lazy, Suspense, useId, useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { AskAnswer, AskSource } from '../data/contract.ts'
import { askQuestion } from '../data/trading.ts'
import { formatSession } from '../format.ts'
import { BRAIN_TEXT, describeFailure, type Failure } from '../strategies/describe.ts'
import forms from '../trading/forms.module.css'
import { readableTool, sourceDays } from './describe.ts'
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
  const [studying, setStudying] = useState(false)
  const [pairs, setPairs] = useState<Pair[]>([])
  const [failure, setFailure] = useState<{ question: string; failed: Failure }>()
  const ready = question.trim() !== ''

  async function ask(text: string) {
    setStudying(true)
    setFailure(undefined)
    try {
      const reply = await askQuestion({ question: text })
      setPairs((kept) => [{ id: Date.now(), question: text, reply }, ...kept].slice(0, KEPT_PAIRS))
    } catch (error) {
      setFailure({ question: text, failed: describeFailure(error, BRAIN_TEXT) })
    } finally {
      setStudying(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !studying) void ask(question.trim())
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Research Desk</h1>
        <span className={styles.subtitle}>Ask about NSE stocks and get an answer checked against the data.</span>
      </header>
      <form className={styles.ask} aria-label="Question" onSubmit={submit}>
        <label className={forms.field}>
          <span className={forms.label}>Your question</span>
          <textarea
            className={`${forms.input} ${styles.box}`}
            value={question}
            maxLength={MAX_QUESTION}
            rows={3}
            aria-describedby={noteId}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </label>
        <p id={noteId} className={styles.note}>
          Answers come only from NSE data its tools can check. The desk never predicts prices, and it says so when the data
          cannot answer.
        </p>
        <div>
          <Button type="submit" variant="secondary" disabled={!ready || studying}>
            {studying ? 'Studying' : 'Ask'}
          </Button>
        </div>
        {failure && 'reason' in failure.failed && (
          <p className={`${styles.reason} ${forms.error}`} role="alert">
            {failure.failed.reason}
          </p>
        )}
      </form>
      {studying && (
        <section className={`${styles.panel} ${styles.studying}`} aria-label="Studying">
          <p className={styles.note} role="status">Studying the data to answer your question. This can take up to five minutes.</p>
          <Skeleton rows={4} />
        </section>
      )}
      {failure && 'retry' in failure.failed && (
        <div className={styles.panel}>
          <ErrorState message={failure.failed.retry} onRetry={() => void ask(failure.question)} />
        </div>
      )}
      {pairs.map((pair) => (
        <Reply key={pair.id} pair={pair} />
      ))}
      {pairs.length === 0 && !studying && (
        <p className={`${styles.panel} ${styles.note}`}>Answers show here, newest first. Nothing is kept after you leave the page.</p>
      )}
    </div>
  )
}
