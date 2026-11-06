import { ExternalLink } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Segmented } from '../components/Segmented.tsx'
import { formatDate, formatTime } from '../format.ts'
import type { TapeItem, TapeKind } from './tape.ts'
import styles from './Tape.module.css'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'agent', label: 'Our agent' },
  { value: 'risk', label: 'Alerts' },
  { value: 'filing', label: 'Filings' },
] as const

type Filter = (typeof FILTERS)[number]['value']

const EMPTY: Record<Filter, string> = {
  all: 'Nothing on the tape yet. Orders, alerts and filings land here as they happen.',
  agent: 'No orders from our agent to show.',
  risk: 'No big-move warnings.',
  filing: 'No filings on your stocks.',
}

/** `15:15` today, `04 Nov 15:15` before. */
const when = (t: number, today: number) => (t >= today ? formatTime(t).slice(0, 5) : `${formatDate(t).slice(0, 6)} ${formatTime(t).slice(0, 5)}`)

type Props = { items: TapeItem[]; today: number; onSelect: (symbol: string) => void; note?: ReactNode }

/** D-101: one line each, newest first; a line opens its stock on the chart. */
export function Tape({ items, today, onSelect, note }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const shown = filter === 'all' ? items : items.filter((i) => i.kind === (filter as TapeKind))
  return (
    <div className={styles.tape}>
      <div className={styles.head}>
        <Segmented label="Show on the tape" options={FILTERS} value={filter} onChange={setFilter} />
        {note}
      </div>
      {shown.length === 0 ? (
        <p className={styles.empty}>{EMPTY[filter]}</p>
      ) : (
        <ol className={styles.lines} aria-label="Live tape">
          {shown.map((item) => (
            <li key={item.key} className={styles.line} data-kind={item.kind}>
              <button type="button" className={styles.pick} onClick={() => onSelect(item.symbol)}>
                <time className={styles.time}>{when(item.t, today)}</time>
                <span className={styles.kind}>{item.label}</span>
                <span className={styles.symbol}>{item.symbol}</span>
                <span className={styles.text}>{item.text}</span>
                {item.note && <span className={styles.note} data-sign={item.sign}>{item.note}</span>}
              </button>
              {item.url && (
                <a className={styles.source} href={item.url} target="_blank" rel="noreferrer" aria-label={`Open the filing: ${item.text}`}>
                  <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
