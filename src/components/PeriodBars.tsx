// A run of periods on one zero line, oldest first: each a column with its result in words, a bar sized against the
// largest result, its name and one line of detail. Trade review's months and a backtest's years use it. The text carries
// every figure; the bars are only their picture.

import type { CSSProperties } from 'react'
import styles from './PeriodBars.module.css'

export type Period = { id: string; name: string; value: number; text: string; detail: string }

export function PeriodBars({ label, periods }: { label: string; periods: Period[] }) {
  const largest = Math.max(1, ...periods.map((p) => Math.abs(p.value)))
  return (
    <ol className={styles.periods} aria-label={label}>
      {periods.map((p, i) => (
        <li key={p.id} className={styles.period} style={{ '--i': i, '--size': Math.abs(p.value) / largest } as CSSProperties}>
          <span className={styles.result} data-sign={Math.sign(p.value)}>{p.text}</span>
          <span className={styles.plot} aria-hidden="true">
            <span className={styles.bar} data-sign={Math.sign(p.value)} />
          </span>
          <span className={styles.name}>{p.name}</span>
          <span className={styles.detail}>{p.detail}</span>
        </li>
      ))}
    </ol>
  )
}
