import type { ReactNode } from 'react'
import styles from './Popover.module.css'

type Props = { id: string; label: string; className?: string; children: ReactNode }

// Native popover: the browser handles Esc, outside clicks and the top layer.
export function Popover({ id, label, className, children }: Props) {
  return (
    <div id={id} popover="auto" role="dialog" aria-label={label} className={[styles.popover, className].filter(Boolean).join(' ')}>
      {children}
    </div>
  )
}
