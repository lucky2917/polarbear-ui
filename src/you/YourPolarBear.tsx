// Contract section 10: what PolarBear remembers about the person, shown in full so nothing is hidden, with a way
// to clear the recent topics. Only non-identifying facts are kept: never a name, phone, balance or holding in rupees.

import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Polar } from '../components/Polar.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { toast } from '../components/Toast.tsx'
import type { Memory } from '../data/contract.ts'
import { clearTopics, fetchMemory } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatDate } from '../format.ts'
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

function Remembered({ memory, onCleared }: { memory: Memory; onCleared: () => void }) {
  async function clear() {
    try {
      await clearTopics()
      toast('Recent topics cleared')
      onCleared()
    } catch {
      toast('The topics could not be cleared. Try again.', 'error')
    }
  }
  return (
    <div className={styles.grid}>
      <Section title="Your style">
        <dl className={styles.facts}>
          <div><dt>Trades</dt><dd>{answerWords('trades', memory.profile.trades)}</dd></div>
          <div><dt>Experience</dt><dd>{answerWords('experience', memory.profile.experience)}</dd></div>
          <div><dt>Wanted first</dt><dd>{answerWords('firstWant', memory.profile.firstWant)}</dd></div>
        </dl>
      </Section>
      <Section title="Your watchlist">
        {memory.watchlist.length === 0 ? <p className={styles.note}>No symbols yet. <Link to="/">Add them in the cockpit</Link>.</p> : (
          <p className={styles.symbols}>{memory.watchlist.join(', ')}</p>
        )}
      </Section>
      <Section title="Your strategies">
        {memory.strategies.length === 0 ? <p className={styles.note}>No saved rules yet.</p> : (
          <ul className={styles.list}>{memory.strategies.map((s) => <li key={s.name}><strong>{s.name}</strong> {s.plain}</li>)}</ul>
        )}
      </Section>
      <Section title="Recent topics">
        {memory.topics.length === 0 ? <p className={styles.note}>Nothing yet. Topics from your questions show here.</p> : (
          <>
            <ul className={styles.list}>
              {memory.topics.map((t) => (
                <li key={`${t.t}|${t.topic}`}><span className={styles.when}>{formatDate(t.t)}</span>{t.topic}</li>
              ))}
            </ul>
            <Button variant="secondary" size={28} onClick={() => void clear()}>Clear topics</Button>
          </>
        )}
      </Section>
      <Section title="Trade checks">
        {memory.tradeChecks.length === 0 ? <p className={styles.note}>No checks yet. File contents are never kept, only a one-line summary.</p> : (
          <ul className={styles.list}>{memory.tradeChecks.map((c) => <li key={c.t}><span className={styles.when}>{formatDate(c.t)}</span>{c.summary}</li>)}</ul>
        )}
      </Section>
    </div>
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
