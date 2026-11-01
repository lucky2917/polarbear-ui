import { useState } from 'react'
import styles from './Digits.module.css'

type Roll = { text: string; value: number | undefined; old: string; way?: 'up' | 'down'; n: number }

/**
 * UI-SPEC 5.6: a price whose changed digits roll, up when it rose and down when it fell. The text is the value
 * itself, so screen readers and tests read it whole.
 */
export function Digits({ text, value, className }: { text: string; value: number | undefined; className?: string }) {
  const [roll, setRoll] = useState<Roll>({ text, value, old: text, n: 0 })
  if (roll.text !== text) {
    const way = value === undefined || roll.value === undefined || value === roll.value ? undefined : value > roll.value ? 'up' : 'down'
    setRoll({ text, value, old: roll.text, way, n: roll.n + 1 })
  }
  // Aligned from the right, so a price that gains a digit rolls the ones that moved, not all of them.
  const shift = roll.old.length - text.length
  return (
    <span className={[styles.digits, className].filter(Boolean).join(' ')} aria-label={text}>
      {[...text].map((char, i) => {
        const same = roll.old[shift + i] === char
        return (
          <span key={same ? `s${i}` : `${roll.n}-${i}`} className={styles.char} data-roll={same ? undefined : roll.way} aria-hidden="true">
            {char}
          </span>
        )
      })}
    </span>
  )
}
