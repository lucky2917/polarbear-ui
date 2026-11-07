// The money waterfall (redesign plan, section 4): one row a step, each bar drawn from where the last step ended, so
// the eye follows the rupees from before charges to what was left. The rows carry every figure as text; the bars are
// only their picture.

import type { CSSProperties } from 'react'
import { formatMoneyChange } from '../format.ts'
import type { MoneyStep } from './describe.ts'
import styles from './Waterfall.module.css'

export function Waterfall({ steps }: { steps: MoneyStep[] }) {
  const ends = steps.flatMap((s) => [s.from, s.to])
  const low = Math.min(0, ...ends)
  const span = Math.max(0, ...ends) - low || 1
  const x = (paise: number) => ((paise - low) / span) * 100
  return (
    <ol className={styles.waterfall} aria-label="Where the money went" style={{ '--zero': `${x(0)}%` } as CSSProperties}>
      {steps.map((step, i) => {
        const value = step.total ? step.to : step.to - step.from
        const sign = Math.sign(value)
        return (
          <li key={step.label} className={styles.step} data-total={step.total || undefined} style={{ '--i': i } as CSSProperties}>
            <span className={styles.label}>{step.label}</span>
            <span className={styles.track} aria-hidden="true">
              <span
                className={styles.bar}
                data-sign={sign}
                data-rise={step.to >= step.from || undefined}
                style={{ left: `${x(Math.min(step.from, step.to))}%`, width: `${Math.abs(x(step.to) - x(step.from))}%` }}
              />
              {i < steps.length - 1 && <span className={styles.link} style={{ left: `${x(step.to)}%` }} />}
            </span>
            <span className={styles.value} data-sign={sign}>{formatMoneyChange(value)}</span>
          </li>
        )
      })}
    </ol>
  )
}
