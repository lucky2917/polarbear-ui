// Everything the chosen account holds and did, every account side by side, and the day's picks: one panel, one list at a
// time. The lists scroll inside it, so the page keeps its length however many rows there are.

import { ArrowDownRight, ArrowUpRight, Download, LayoutGrid, Search, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Tabs } from '../components/Tabs.tsx'
import table from '../components/Table.module.css'
import { useValue } from '../data/live.ts'
import { formatMoneyChange, formatPercent, formatPrice, formatQty, formatRupees } from '../format.ts'
import { ALL_LIVE, type Book, type Held, type Sent } from './books.ts'
import { Kind, show, sign, SortHead, useCash } from './parts.tsx'
import { prefs, setPrefs } from './prefs.ts'
import { moveOf, nextSort, NO_FILTER, returnOf, shownBooks, shownHeld, shownSent, valueOf, type BookKey, type Filter, type HeldKey, type ResultFilter, type SentKey, type SideFilter, type Sort } from './rows.ts'
import screen from '../components/Screen.module.css'
import styles from './Workspace.module.css'

type Tab = 'positions' | 'orders' | 'accounts' | 'picks'

const SIDES: { value: SideFilter; label: string }[] = [{ value: 'all', label: 'Long and short' }, { value: 'long', label: 'Long only' }, { value: 'short', label: 'Short only' }]
const RESULTS: { value: ResultFilter; label: string }[] = [{ value: 'all', label: 'All results' }, { value: 'winning', label: 'Winning' }, { value: 'losing', label: 'Losing' }]
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
// A tile this far from its entry, in percent, takes the full tint.
const FULL_TINT = 3

type PickProps = { selected: string; onSelect: (symbol: string) => void }

function Side({ long }: { long: boolean }) {
  const Icon = long ? ArrowUpRight : ArrowDownRight
  return <span className={styles.side}><Icon size={13} strokeWidth={2} aria-hidden="true" />{long ? 'Long' : 'Short'}</span>
}

function PositionsTable({ rows, several, selected, onSelect, sort, onSort }: PickProps & { rows: Held[]; several: boolean; sort: Sort<HeldKey>; onSort: (key: HeldKey) => void }) {
  const cash = useCash()
  const head = { sort, onSort }
  return (
    <table className={`${table.table} ${screen.table}`} aria-label="Open positions">
      <thead>
        <tr>
          <SortHead column="symbol" {...head}>Symbol</SortHead>
          <SortHead column="side" {...head}>Side</SortHead>
          {several && <th scope="col">Broker</th>}
          <SortHead column="qty" num hide="phone" {...head}>Qty</SortHead>
          <SortHead column="value" num hide="narrow" {...head}>Value</SortHead>
          <SortHead column="entry" num hide="small" {...head}>Entry</SortHead>
          <SortHead column="last" num hide="phone" {...head}>Last price</SortHead>
          <SortHead column="move" num {...head}>Change</SortHead>
          <SortHead column="pnl" num {...head}>P&amp;L</SortHead>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={`${p.book}|${p.symbol}`} aria-selected={p.symbol === selected} onClick={() => onSelect(p.symbol)}>
            <td><button type="button" className={screen.pick} onClick={() => onSelect(p.symbol)}>{p.symbol}</button></td>
            <td><Side long={p.qty > 0} /></td>
            {several && <td className={styles.quiet}>{p.book}</td>}
            <td className={table.num} data-hide="phone">{formatQty(Math.abs(p.qty))}</td>
            <td className={table.num} data-hide="narrow">{cash(valueOf(p), (n) => formatRupees(Math.round(n / 100) * 100))}</td>
            <td className={table.num} data-hide="small">{formatPrice(p.entry)}</td>
            <td className={table.num} data-hide="phone">{formatPrice(p.last)}</td>
            <td className={table.num}>{show(moveOf(p), formatPercent)}</td>
            <td className={`${table.num} ${styles.strong}`} data-sign={sign(p.pnl)}>{cash(p.pnl, formatMoneyChange)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The same positions as a board: the stronger the tint, the further the stock is from its entry, for or against. */
function PositionTiles({ rows, selected, onSelect }: PickProps & { rows: Held[] }) {
  const cash = useCash()
  return (
    <ul className={styles.tiles} aria-label="Open positions">
      {rows.map((p) => {
        const move = moveOf(p)
        return (
          <li key={`${p.book}|${p.symbol}`}>
            <button
              type="button"
              className={styles.tile}
              aria-pressed={p.symbol === selected}
              data-sign={sign(p.pnl)}
              style={{ ['--tint' as string]: `${Math.min(1, Math.abs(move ?? 0) / FULL_TINT) * 30 + 6}%` }}
              onClick={() => onSelect(p.symbol)}
            >
              <span className={styles.tileName}>{p.symbol}</span>
              <span className={styles.tileSide}>{p.qty > 0 ? 'Long' : 'Short'}</span>
              <span className={styles.tilePnl}>{cash(p.pnl, formatMoneyChange)}</span>
              <span className={styles.tileMove}>{show(move, formatPercent)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function OrdersTable({ rows, selected, onSelect, sort, onSort }: PickProps & { rows: Sent[]; sort: Sort<SentKey>; onSort: (key: SentKey) => void }) {
  const cash = useCash()
  const head = { sort, onSort }
  const results = rows.some((o) => o.net !== undefined)
  return (
    <table className={`${table.table} ${screen.table}`} aria-label="Orders">
      <thead>
        <tr>
          <SortHead column="symbol" {...head}>Symbol</SortHead>
          <SortHead column="side" {...head}>Side</SortHead>
          <SortHead column="status" {...head}>Status</SortHead>
          <SortHead column="qty" num hide="phone" {...head}>Quantity</SortHead>
          <SortHead column="planned" num hide="phone" {...head}>Planned price</SortHead>
          {results && <SortHead column="net" num {...head}>Net P&amp;L</SortHead>}
        </tr>
      </thead>
      <tbody>
        {rows.map((o, i) => (
          <tr key={`${o.symbol}-${i}`} aria-selected={o.symbol === selected} onClick={() => onSelect(o.symbol)}>
            <td><button type="button" className={screen.pick} onClick={() => onSelect(o.symbol)}>{o.symbol}</button></td>
            <td><Side long={o.side === 'buy'} /></td>
            <td className={styles.status}>{o.status}</td>
            <td className={table.num} data-hide="phone">{formatQty(o.qty)}</td>
            <td className={table.num} data-hide="phone">{formatPrice(o.planned)}</td>
            {results && <td className={`${table.num} ${styles.strong}`} data-sign={sign(o.net)}>{cash(o.net, formatMoneyChange)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function AccountsTable({ rows, chosen, onChoose, sort, onSort }: { rows: Book[]; chosen: string; onChoose: (id: string) => void; sort: Sort<BookKey>; onSort: (key: BookKey) => void }) {
  const cash = useCash()
  const head = { sort, onSort }
  return (
    <table className={`${table.table} ${screen.table}`} aria-label="All accounts">
      <thead>
        <tr>
          <SortHead column="name" {...head}>Account</SortHead>
          <SortHead column="kind" {...head}>Money</SortHead>
          <SortHead column="state" hide="narrow" {...head}>Status</SortHead>
          <SortHead column="open" num hide="phone" {...head}>Open</SortHead>
          <SortHead column="capital" num hide="phone" {...head}>Capital</SortHead>
          <SortHead column="return" num {...head}>Return</SortHead>
          <SortHead column="pnl" num {...head}>P&amp;L</SortHead>
        </tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.id} aria-selected={b.id === chosen} onClick={() => onChoose(b.id)}>
            <td><button type="button" className={screen.pick} onClick={() => onChoose(b.id)}>{b.name}</button></td>
            <td><Kind real={b.real} /></td>
            <td className={styles.quiet} data-hide="narrow">{b.state}</td>
            <td className={table.num} data-hide="phone">{formatQty(b.held.length)}</td>
            <td className={table.num} data-hide="phone">{cash(b.capital, formatRupees)}</td>
            <td className={table.num} data-sign={sign(b.pnl)}>{show(returnOf(b), formatPercent)}</td>
            <td className={`${table.num} ${styles.strong}`} data-sign={sign(b.pnl)}>{cash(b.pnl, formatMoneyChange)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type Props = {
  book: Book
  books: Book[]
  sent: Sent[]
  /** The day the orders are from, when it is not today. */
  past?: string
  symbol: string
  onSymbol: (symbol: string) => void
  onBook: (id: string) => void
  picks?: { count: number; content: ReactNode }
  onDownload?: () => void
}

export function Workspace({ book, books, sent, past, symbol, onSymbol, onBook, picks, onDownload }: Props) {
  const p = useValue(prefs)
  const [chosen, setTab] = useState<Tab>()
  const [filter, setFilter] = useState<Filter>(NO_FILTER)
  const [heldSort, setHeldSort] = useState<Sort<HeldKey>>({ key: 'pnl', direction: 'desc' })
  const [sentSort, setSentSort] = useState<Sort<SentKey>>({ key: 'net', direction: 'desc' })
  const [bookSort, setBookSort] = useState<Sort<BookKey>>({ key: 'return', direction: 'desc' })

  const tab = chosen ?? (book.held.length === 0 && sent.length > 0 ? 'orders' : 'positions')
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'positions', label: 'Positions', count: book.held.length },
    { value: 'orders', label: 'Orders', count: sent.length },
    { value: 'accounts', label: 'All accounts', count: books.length },
    ...(picks ? [{ value: 'picks' as const, label: 'Picks', count: picks.count }] : []),
  ]
  const held = shownHeld(book.held, filter, heldSort)
  const orders = shownSent(sent, filter, sentSort)
  const accounts = shownBooks(books, filter.query, bookSort)
  const total = { positions: book.held.length, orders: sent.length, accounts: books.length, picks: 0 }[tab]
  const shown = { positions: held.length, orders: orders.length, accounts: accounts.length, picks: 0 }[tab]
  const narrowed = filter.query !== '' || (tab !== 'accounts' && (filter.side !== 'all' || filter.result !== 'all'))

  return (
    <section aria-label="Trades and accounts" className={screen.panel} data-rows={p.rows}>
      <div className={screen.panelHead}>
        <Tabs label="Trades and accounts" tabs={tabs} value={tab} onChange={setTab} />
        {onDownload && <Button variant="ghost" className={styles.download} aria-label="Download trades" onClick={onDownload}><Download {...ICON} />Download</Button>}
      </div>
      {tab === 'picks' ? <div className={screen.body}>{picks?.content}</div> : (
        <>
          <div className={screen.tools}>
            <label className={screen.search}>
              <Search size={15} strokeWidth={1.5} aria-hidden="true" />
              <input type="search" aria-label={tab === 'accounts' ? 'Find an account in the table' : 'Find a stock'} placeholder={tab === 'accounts' ? 'Find an account' : 'Find a stock'} value={filter.query} onChange={(e) => setFilter({ ...filter, query: e.target.value })} />
            </label>
            {tab !== 'accounts' && (
              <>
                <select className={screen.select} aria-label="Side" value={filter.side} onChange={(e) => setFilter({ ...filter, side: e.target.value as SideFilter })}>
                  {SIDES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <select className={screen.select} aria-label="Result" value={filter.result} onChange={(e) => setFilter({ ...filter, result: e.target.value as ResultFilter })}>
                  {RESULTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </>
            )}
            {narrowed && <Button variant="ghost" size={28} onClick={() => setFilter(NO_FILTER)}>Clear</Button>}
            <span className={screen.count}>
              {narrowed ? `${formatQty(shown)} of ${formatQty(total)}` : tab === 'orders' && past ? past : ''}
            </span>
            {tab === 'positions' && (
              <span className={styles.layouts} role="group" aria-label="Show positions as">
                <button type="button" aria-label="Table" title="Table" aria-pressed={p.layout === 'table'} onClick={() => setPrefs({ layout: 'table' })}><Table2 {...ICON} /></button>
                <button type="button" aria-label="Tiles" title="Tiles" aria-pressed={p.layout === 'tiles'} onClick={() => setPrefs({ layout: 'tiles' })}><LayoutGrid {...ICON} /></button>
              </span>
            )}
          </div>
          <div className={screen.body} tabIndex={-1}>
            {total === 0 ? (
              <p className={screen.none}>{tab === 'orders' ? `No orders in ${book.name} yet.` : `No open positions in ${book.name}.`}</p>
            ) : shown === 0 ? (
              <p className={screen.none}>Nothing matches these filters.</p>
            ) : tab === 'accounts' ? (
              <AccountsTable rows={accounts} chosen={book.id} onChoose={onBook} sort={bookSort} onSort={(key) => setBookSort(nextSort(bookSort, key, ['name', 'kind', 'state']))} />
            ) : tab === 'orders' ? (
              <OrdersTable rows={orders} selected={symbol} onSelect={onSymbol} sort={sentSort} onSort={(key) => setSentSort(nextSort(sentSort, key, ['symbol', 'side', 'status']))} />
            ) : p.layout === 'tiles' ? (
              <PositionTiles rows={held} selected={symbol} onSelect={onSymbol} />
            ) : (
              <PositionsTable rows={held} several={book.id === ALL_LIVE} selected={symbol} onSelect={onSymbol} sort={heldSort} onSort={(key) => setHeldSort(nextSort(heldSort, key, ['symbol']))} />
            )}
          </div>
        </>
      )}
    </section>
  )
}
