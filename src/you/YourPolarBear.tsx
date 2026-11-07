// Contract section 10: what PolarBear remembers about the person, shown in full so nothing is hidden, with a way
// to clear the history. Only non-identifying facts are kept: never a name, phone, balance or holding in rupees.

import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Polar } from '../components/Polar.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { toast } from '../components/Toast.tsx'
import type { Memory, MemoryTradeCheck } from '../data/contract.ts'
import { clearHistory, fetchMemory } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatDate, formatMoneyChange, formatQty, formatSession, formatShare } from '../format.ts'
import { STEPS } from '../onboarding/steps.ts'
import styles from './YourPolarBear.module.css'

/** An onboarding answer in the words the person chose it by. */
function answerWords(field: 'trades' | 'experience' | 'firstWant', value: string | null): string {
  const step = STEPS.find((s) => s.field === field)
  return (step?.choices as { value: string; label: string }[] | undefined)?.find((c) => c.value === value)?.label ?? 'Not said'
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  )
}

/** One remembered Trade check in a line: who, the span, the round trips and what they made after charges. */
function checkLine(c: MemoryTradeCheck): string {
  const parts = [c.broker, `${formatSession(c.from)} to ${formatSession(c.to)}`, `${formatQty(c.roundTrips)} round trips`, `${formatMoneyChange(c.netPnl)} net`, `${formatShare(c.winRate)} won`]
  return parts.filter((part) => part !== null).join(' · ')
}

function Remembered({ memory, onCleared }: { memory: Memory; onCleared: () => void }) {
  const hasHistory = memory.questions.length + memory.strategies.length + memory.tradeChecks.length > 0
  async function clear() {
    try {
      await clearHistory()
      toast('History cleared')
      onCleared()
    } catch {
      toast('The history could not be cleared. Try again.', 'error')
    }
  }
  return (
    <>
      <div className={styles.grid}>
        <Section title="Your style">
          <dl className={styles.facts}>
            <div><dt>Trades</dt><dd>{answerWords('trades', memory.profile.trades)}</dd></div>
            <div><dt>Experience</dt><dd>{answerWords('experience', memory.profile.experience)}</dd></div>
            <div><dt>Wanted first</dt><dd>{answerWords('firstWant', memory.profile.firstWant)}</dd></div>
          </dl>
        </Section>
        <Section title="Your watchlist">
          {memory.watchlist.length === 0 ? <p className={styles.note}>No symbols yet. <Link to="/cockpit">Add them in the cockpit</Link>.</p> : (
            <p className={styles.symbols}>{memory.watchlist.join(', ')}</p>
          )}
        </Section>
        <Section title="Rules you tested">
          {memory.strategies.length === 0 ? <p className={styles.note}>No rules yet. The last five you backtest show here.</p> : (
            <ul className={styles.list}>{memory.strategies.map((r) => <li key={r.t}><span className={styles.when}>{formatDate(r.t)}</span>{r.plain}</li>)}</ul>
          )}
        </Section>
        <Section title="Recent questions">
          {memory.questions.length === 0 ? <p className={styles.note}>Nothing yet. The topics of your questions show here.</p> : (
            <ul className={styles.list}>
              {memory.questions.map((q) => (
                <li key={`${q.t}|${q.topic}`} title={q.question}><span className={styles.when}>{formatDate(q.t)}</span>{q.topic}</li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Trade checks">
          {memory.tradeChecks.length === 0 ? <p className={styles.note}>No checks yet. A file is never kept, only its span and result.</p> : (
            <ul className={styles.list}>{memory.tradeChecks.map((c) => <li key={c.t}><span className={styles.when}>{formatDate(c.t)}</span>{checkLine(c)}</li>)}</ul>
          )}
        </Section>
      </div>
      {hasHistory && (
        <div className={styles.clear}>
          <Button variant="secondary" size={32} onClick={() => void clear()}>Clear history</Button>
          <p className={styles.note}>Clears your recent questions, the rules you tested and your trade checks. Your style and watchlist stay.</p>
        </div>
      )}
    </>
  )
}

export function YourPolarBear() {
  const memory = useRequest('memory', fetchMemory)
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Polar state="idle" size={56} />
        <div>
          <h1>Your PolarBear</h1>
          <p className={styles.subtitle}>Polar knows your style, your watchlist and your strategies.</p>
        </div>
      </header>
      <p className={styles.note}>
        Answers use these facts to fit you, and every figure is still checked against NSE data. Your name, phone, balances and holdings
        are never part of it.
      </p>
      {memory.failed ? (
        <ErrorState message="Could not load what PolarBear remembers." onRetry={memory.retry} />
      ) : memory.data ? (
        <Remembered memory={memory.data} onCleared={memory.retry} />
      ) : (
        <Skeleton rows={6} />
      )}
    </div>
  )
}
