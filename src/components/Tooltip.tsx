import { useState, type ReactNode } from 'react'
import styles from './Tooltip.module.css'

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      className={styles.anchor}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      // Mouse clicks also focus; showing on them would leave the tip up after the pointer leaves.
      onFocus={(event) => setOpen(event.target.matches(':focus-visible'))}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
    >
      {children}
      {open && <span aria-hidden="true" className={styles.tip}>{label}</span>}
    </span>
  )
}
