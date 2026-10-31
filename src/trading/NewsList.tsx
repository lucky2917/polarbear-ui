import table from '../components/Table.module.css'
import type { NewsItem } from '../data/contract.ts'
import { istDayStart, useNow } from '../data/live.ts'
import { formatDate, formatTime } from '../format.ts'
import styles from './NewsList.module.css'

/** UI-SPEC 7.2: newest first; a headline opens the NSE filing in a new tab. */
export function NewsList({ items, empty }: { items: NewsItem[]; empty: string }) {
  const today = istDayStart(useNow())
  if (items.length === 0) return <p className={table.empty}>{empty}</p>
  return (
    <ul className={styles.list} aria-label="Announcements">
      {items.map((n) => (
        <li key={n.id} className={styles.item}>
          <time className={styles.time}>{n.t >= today ? formatTime(n.t) : formatDate(n.t)}</time>
          <span className={styles.symbol}>{n.symbol}</span>
          <span className={styles.category}>{n.category}</span>
          <a className={styles.headline} href={n.url} target="_blank" rel="noreferrer">{n.headline}</a>
        </li>
      ))}
    </ul>
  )
}
