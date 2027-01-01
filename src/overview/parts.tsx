// Small pieces the overview's panels share.

import { ArrowDown, ArrowUp } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { useValue } from '../data/live.ts'
import { MISSING } from '../format.ts'
import { prefs } from './prefs.ts'
import type { Sort } from './rows.ts'
import styles from './parts.module.css'

const COVERED = '₹••••'

export const sign = (n: number | undefined) => (n === undefined ? undefined : Math.sign(n))
export const show = (n: number | undefined, format: (n: number) => string) => (n === undefined ? MISSING : format(n))

/** Shows an amount, or covers it while the person hides amounts; a missing one stays missing. */
export function useCash(): (n: number | undefined, format: (n: number) => string) => string {
  const { hidden } = useValue(prefs)
  return (n, format) => (n === undefined ? MISSING : hidden ? COVERED : format(n))
}

export function Kind({ real }: { real: boolean }) {
  return <span className={styles.kind} data-real={real || undefined}>{real ? 'REAL' : 'PAPER'}</span>
}

type HeadProps<K extends string> = { column: K; sort: Sort<K>; onSort: (column: K) => void; num?: boolean; hide?: 'narrow' | 'small' | 'phone'; children: ReactNode }

/** A column's head that sorts by it, saying which way it runs. */
export function SortHead<K extends string>({ column, sort, onSort, num, hide, children }: HeadProps<K>) {
  const active = sort.key === column
  const Icon = sort.direction === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" data-hide={hide} className={num ? styles.num : undefined} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" className={styles.sort} onClick={() => onSort(column)}>
        {children}
        <Icon size={12} strokeWidth={2} aria-hidden="true" data-active={active || undefined} />
      </button>
    </th>
  )
}

const EDGE = 12
const PHONE = 768

/** Puts a popover under the button that opens it; it lives in the top layer, which knows nothing of the page's layout. */
export function placeUnder(event: MouseEvent<HTMLElement>, id: string, align: 'start' | 'end' = 'start') {
  const box = event.currentTarget.getBoundingClientRect()
  const menu = document.getElementById(id)
  if (!menu) return
  // A phone has no room under a button near the middle of the screen, so there the menu rises from the bottom edge.
  if (innerWidth < PHONE) {
    Object.assign(menu.style, { top: 'auto', right: `${EDGE}px`, bottom: `${EDGE}px`, left: `${EDGE}px`, maxHeight: '75dvh' })
    return
  }
  menu.style.bottom = 'auto'
  menu.style.top = `${box.bottom + 8}px`
  menu.style.maxHeight = `${Math.max(200, innerHeight - box.bottom - 8 - EDGE)}px`
  if (align === 'start') {
    menu.style.left = `${Math.max(EDGE, box.left)}px`
    menu.style.right = 'auto'
  } else {
    menu.style.left = 'auto'
    menu.style.right = `${Math.max(EDGE, innerWidth - box.right)}px`
  }
}
