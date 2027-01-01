import type { NewsItem } from '../data/contract.ts'
import { istDayStart, useNow } from '../data/live.ts'
import { formatDate, formatTime } from '../format.ts'
import styles from './NewsList.module.css'

/** UI-SPEC 7.4: newest first; a headline opens the NSE filing in a new tab. */
export function NewsList({ items, empty }: { items: NewsItem[]; empty: string }) {
  const today = istDayStart(useNow())
  if (items.length === 0) return <p>{empty}</p>
  return (
    <ul className={styles.list} aria-label="Announcements">
      {items.map((n) => (
        <li key={n.id} className={styles.item}>
          <a className={styles.headline} href={n.url} target="_blank" rel="noreferrer">{n.headline}</a>
          <time>{n.t >= today ? formatTime(n.t) : formatDate(n.t)}</time>
          <span>{n.category}</span>
        </li>
      ))}
    </ul>
  )
}
