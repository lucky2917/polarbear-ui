// Pieces the Morning Edge's pages share.

import { CircleX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GapDrop } from '../data/contract.ts'
import { formatPercent, MISSING } from '../format.ts'
import { EDGE_LISTS } from './describe.ts'
import styles from './Predictions.module.css'

const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export function Unreadable({ children }: { children: ReactNode }) {
  return <p className={styles.unreadable}><CircleX {...ICON} />{children}</p>
}

export const SHADOW_NOTE = "Our models' predictions. They place no orders. Forecast, not advice."

export function MockNote() {
  return <p className={styles.mock}>Mock data from the development server. These numbers are invented.</p>
}

export const show = (value: number | undefined, format: (n: number) => string) => (value === undefined ? MISSING : format(value))
export const signOf = (value: number | undefined) => (value === undefined ? undefined : Math.sign(value))

export function DroppedList({ dropped }: { dropped: GapDrop[] }) {
  return (
    <section aria-label="Dropped by the gap check" className={styles.dropped}>
      <h3>Dropped by the gap check</h3>
      <ul>
        {dropped.map((d) => (
          <li key={d.symbol}>
            <Link to={`/predictions/${encodeURIComponent(d.symbol)}`} className={styles.symbol}>{d.symbol}</Link>
            <span>{EDGE_LISTS[d.side].title}</span>
            <span className={styles.numText}>pre-open gap {formatPercent(d.gapPct)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
