// UI-SPEC 7.12 Research Desk: a person asks about NSE stocks and polarbear-core's research brain answers with figures it
// checked against its tools' data, or declines and says why. The question's steps land on an investigation board as
// they happen, and the answer writes itself under the sources it came from. The page shows what core sent and writes
// nothing about the market itself.

import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { PlanSheet } from '../billing/Sheets.tsx'
import { BrainLine, DeepThinking, PausedPanel, TASTE_NOTE, useDeepThinking } from '../components/AiControls.tsx'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero } from '../components/Hero.tsx'
import screen from '../components/Screen.module.css'
import { reducedMotion } from '../components/motion.ts'
import { useStreamed, type Run } from '../components/useStreamed.ts'
import { useBrain } from '../data/brain.ts'
import type { AskAnswer, AskSource } from '../data/contract.ts'
import { formatSession } from '../format.ts'
import { BRAIN_TEXT } from '../strategies/describe.ts'
import forms from '../trading/forms.module.css'
import { linkParts, readableTool, runOutcome, sourceDays, webLink } from './describe.ts'
import { Investigation } from '../components/Investigation.tsx'
import styles from './Research.module.css'

const AnswerChart = lazy(() => import('./AnswerChart.tsx'))

const MAX_QUESTION = 1000
const KEPT_PAIRS = 5
const WAITING = 'Studying the data to answer your question. This can take up to five minutes.'
// The answer writes itself in about a second, whatever its length.
const WRITE_TICK_MS = 16
const WRITE_TICKS = 70

/** Questions of the kinds the desk is examined on (core's brain exam); the first is the landing's recorded example. */
export const TRY_QUESTIONS = [
  'How did RELIANCE do this year?',
  'Which did better in 2025, HDFCBANK or ICICIBANK, and by how much did each move?',
  'How many NSE stocks rose and how many fell on 30 October 2026?',
]

type Pair = { id: number; question: string; reply: AskAnswer }

/** A cited article opens in a new tab, its site named beside it; any other source is its name. */
function SourceName({ source }: { source: AskSource }) {
  const link = webLink(source.url)
  if (!link) return <span>{source.source}</span>
  return (
    <span>
      <a href={link.href} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}>
        {source.source}
      </a>{' '}
      <span className={styles.days}>{link.site}</span>
    </span>
  )
}

function Sources({ sources }: { sources: AskSource[] }) {
  if (sources.length === 0) return null
  return (
    <section aria-label="Sources" className={styles.sources}>
      <h3 className={styles.label}>Sources</h3>
      <ul>
        {sources.map((source, i) => (
          <li key={i}>
            <span className={styles.tool}>{readableTool(source.tool)}</span>
            <SourceName source={source} />
            <span className={styles.days}>{sourceDays(source)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Linked({ text }: { text: string }) {
  return linkParts(text).map((part, i) =>
    part.href ? (
      <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}>
        {part.text}
      </a>
    ) : (
      part.text
    ),
  )
}

/** A fresh answer writes itself out; the rest of its text holds its place, so the panel never jumps as it grows.
 * Its links open once it is fully written. */
function Written({ text, fresh }: { text: string; fresh: boolean }) {
  const [shown, setShown] = useState(() => (fresh && !reducedMotion() ? 0 : text.length))
  useEffect(() => {
    if (shown >= text.length) return
    const timer = setTimeout(() => setShown((n) => Math.min(text.length, n + Math.ceil(text.length / WRITE_TICKS))), WRITE_TICK_MS)
    return () => clearTimeout(timer)
  }, [shown, text.length])
  return (
    <p className={styles.answer}>
      {shown < text.length ? text.slice(0, shown) : <Linked text={text} />}
      {shown < text.length && <span className={styles.unwritten}>{text.slice(shown)}</span>}
    </p>
  )
}

/** The answer under its sources: what the desk checked against, then what it found, or why it shows nothing. */
function Answer({ reply, fresh = false }: { reply: AskAnswer; fresh?: boolean }) {
  return (
    <>
      <Sources sources={reply.sources} />
      {reply.answer !== undefined ? (
        <>
          <Written text={reply.answer} fresh={fresh} />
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
      <p className={styles.note}>Data through {formatSession(reply.dataThrough)}</p>
    </>
  )
}

/** An answer or decline kept from earlier in this visit, with its question. */
function Reply({ pair: { question, reply } }: { pair: Pair }) {
  return (
    <article className={styles.panel}>
      <h2 className={styles.question}>{question}</h2>
      <Answer reply={reply} />
    </article>
  )
}

type CaseProps = { question: string; run: Run<AskAnswer>; waiting: string; compact?: boolean }

/** The question being worked on: its board of steps, then the answer under its sources once it arrives. Shared with the Ask drawer. */
export function Case({ question, run, waiting, compact }: CaseProps) {
  return (
    <article className={styles.panel} data-compact={compact || undefined}>
      <h2 className={styles.question}>{question}</h2>
      <Investigation log={run.log} outcome={runOutcome(run)} waiting={waiting} compact={compact} />
      {run.state === 'done' && <Answer reply={run.result} fresh />}
    </article>
  )
}

export function Research() {
  const noteId = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  const [question, setQuestion] = useState('')
  const [asked, setAsked] = useState('')
  const [pairs, setPairs] = useState<Pair[]>([])
  const deep = useDeepThinking()
  const brain = useBrain()
  const desk = useStreamed<AskAnswer>('/v0/ask', '/v0/ask/resume', BRAIN_TEXT)
  const { run } = desk
  const studying = run?.state === 'running'
  const ready = question.trim() !== ''

  async function keep(reply: Promise<AskAnswer | undefined>, text: string) {
    const answer = await reply
    if (answer) setPairs((kept) => [{ id: Date.now(), question: text, reply: answer }, ...kept].slice(0, KEPT_PAIRS))
    brain.refresh()
  }

  function ask(text: string) {
    setAsked(text)
    void keep(desk.start({ question: text, thinking: deep.on }), text)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !studying) ask(question.trim())
  }

  function edit(text: string) {
    setQuestion(text)
    brain.nudge()
  }

  const failed = run?.state === 'failed' ? run.failed : undefined
  // The answer on the board is the newest one kept, so it shows once.
  const current = run?.state === 'done' ? run.result : undefined
  const kept = pairs.filter((p) => p.reply !== current)

  return (
    <div className={screen.screen}>
      <PlanSheet
        sheet={desk.sheet ?? deep.sheet}
        onClose={() => {
          desk.closeSheet()
          deep.closeSheet()
        }}
      />
      <Hero
        label="Research Desk"
        kicker={<BrainLine status={brain.status} />}
        title="Research Desk"
        lede="Ask about any NSE stock or the market's news. Every figure in an answer is checked against NSE data or its article before you see it."
      />
      <div className={screen.columns} data-input="">
        <form className={`${screen.panel} ${screen.scroll} ${styles.ask}`} aria-label="Question" onSubmit={submit}>
          <label className={forms.field}>
            <span className={forms.label}>Your question</span>
            <textarea
              ref={box}
              className={`${forms.input} ${styles.box}`}
              value={question}
              maxLength={MAX_QUESTION}
              rows={5}
              aria-describedby={noteId}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <div className={styles.actions}>
            <Button type="submit" variant="primary" disabled={!ready || studying}>
              {studying ? 'Studying' : 'Ask'}
            </Button>
            <DeepThinking on={deep.on} allowed={deep.allowed} taste={deep.taste} onToggle={deep.toggle} />
          </div>
          {deep.taste && <p className={styles.note}>{TASTE_NOTE}</p>}
          {failed && 'reason' in failed && (
            <p className={`${styles.reason} ${forms.error}`} role="alert">
              {failed.reason}
            </p>
          )}
          <div role="group" aria-label="Try this question" className={styles.try}>
            <span className={styles.tryLabel}>Try this question</span>
            {TRY_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className={styles.suggestion}
                disabled={studying}
                onClick={() => {
                  edit(q)
                  box.current?.focus()
                }}
              >
                {q}
              </button>
            ))}
          </div>
          <p id={noteId} className={`${styles.note} ${styles.terms}`}>
            Answers come only from NSE data and news articles its tools can check, with a link to every article. The desk never
            predicts prices, and it says so when the data cannot answer.
          </p>
        </form>
        <section className={`${screen.panel} ${screen.scroll} ${styles.answers}`} aria-label="Answers" tabIndex={0}>
          {run && <Case question={asked} run={run} waiting={WAITING} />}
          {run?.state === 'paused' && <PausedPanel onResume={() => void keep(desk.resume(), asked)} />}
          {failed && 'retry' in failed && <ErrorState message={failed.retry} onRetry={() => ask(asked)} />}
          {kept.map((pair) => <Reply key={pair.id} pair={pair} />)}
          {pairs.length === 0 && !run && (
            <div className={styles.none}>
              <h2>Your answer shows here</h2>
              <ol>
                <li>You see each step as the desk looks up prices, filings and news.</li>
                <li>The sources come first, each with the dates it covers.</li>
                <li>The answer follows, with a chart when the data makes one.</li>
              </ol>
              <p className={styles.note}>The newest answer is on top. Nothing is kept after you leave the page.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
