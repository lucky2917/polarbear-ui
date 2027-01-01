import { Check, ChevronDown, Pin, Search } from 'lucide-react'
import { useState } from 'react'
import { Popover } from '../components/Popover.tsx'
import { useValue } from '../data/live.ts'
import { formatMoneyChange } from '../format.ts'
import type { Book } from './books.ts'
import { Kind, placeUnder, sign, useCash } from './parts.tsx'
import { prefs, setPrefs } from './prefs.ts'
import { shownBooks } from './rows.ts'
import styles from './AccountPicker.module.css'

const MENU = 'overview-accounts'
const GROUPS = [
  { id: 'live', title: 'Live accounts' },
  { id: 'edge', title: 'Morning Edge agents' },
  { id: 'trader', title: 'AI Trader portfolios' },
] as const

/** The page's title is the account on screen, and choosing another one starts here. */
export function AccountPicker({ books, book, onSelect }: { books: Book[]; book: Book; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const { account } = useValue(prefs)
  const cash = useCash()
  const found = shownBooks(books, query, { key: 'name', direction: 'asc' })
  return (
    <>
      <h1 className={styles.title}>
        <button type="button" className={styles.trigger} popoverTarget={MENU} aria-label={`Account: ${book.name}. Choose another`} onClick={(e) => placeUnder(e, MENU)}>
          <span className={styles.name}>{book.name}</span>
          <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <Kind real={book.real} />
      </h1>
      <Popover id={MENU} label="Accounts" className={styles.menu}>
        <label className={styles.search}>
          <Search size={15} strokeWidth={1.5} aria-hidden="true" />
          <input type="search" aria-label="Find an account" placeholder="Find an account" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {found.length === 0 && <p className={styles.none}>No account matches “{query.trim()}”.</p>}
        {GROUPS.map(({ id, title }) => {
          // The engine lists accounts by size, which reads better than by name; the search only narrows it.
          const group = books.filter((b) => b.group === id && found.includes(b))
          return group.length === 0 ? null : (
            <section key={id} aria-label={title}>
              <h2 className={styles.group}>{title}</h2>
              <ul>
                {group.map((b) => (
                  <li key={b.id} className={styles.row}>
                    <button
                      type="button"
                      className={styles.account}
                      aria-current={b.id === book.id ? 'true' : undefined}
                      onClick={() => {
                        onSelect(b.id)
                        document.getElementById(MENU)?.hidePopover()
                      }}
                    >
                      <span className={styles.tick}>{b.id === book.id && <Check size={15} strokeWidth={2} aria-hidden="true" />}</span>
                      <span className={styles.accountName}>{b.name}</span>
                      <Kind real={b.real} />
                      <span className={styles.pnl} data-sign={sign(b.pnl)}>{cash(b.pnl, formatMoneyChange)}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.pin}
                      aria-pressed={account === b.id}
                      aria-label={account === b.id ? `Stop opening on ${b.name}` : `Open this page on ${b.name}`}
                      title={account === b.id ? 'Opens first. Click to undo' : 'Open this page on this account'}
                      onClick={() => setPrefs({ account: account === b.id ? undefined : b.id })}
                    >
                      <Pin size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </Popover>
    </>
  )
}
