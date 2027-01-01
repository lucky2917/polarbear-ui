import type { Book, Held, Sent } from './books.ts'

export type Direction = 'asc' | 'desc'
export type Sort<K extends string> = { key: K; direction: Direction }
export type SideFilter = 'all' | 'long' | 'short'
export type ResultFilter = 'all' | 'winning' | 'losing'
export type Filter = { query: string; side: SideFilter; result: ResultFilter }

export const NO_FILTER: Filter = { query: '', side: 'all', result: 'all' }

export type HeldKey = 'symbol' | 'side' | 'qty' | 'value' | 'entry' | 'last' | 'move' | 'pnl'
export type SentKey = 'symbol' | 'side' | 'qty' | 'planned' | 'status' | 'net'
export type BookKey = 'name' | 'kind' | 'capital' | 'pnl' | 'return' | 'open' | 'state'

/** The price's move since the entry, in percent; a short earns when it is negative. */
export const moveOf = (p: Held): number | undefined => (p.entry > 0 ? ((p.last - p.entry) / p.entry) * 100 : undefined)
export const valueOf = (p: Held): number => Math.abs(p.qty) * p.last
export const returnOf = (b: Book): number | undefined => (b.pnl === undefined || !b.capital ? undefined : (b.pnl / b.capital) * 100)

type Value = string | number | undefined

const HELD: Record<HeldKey, (p: Held) => Value> = { symbol: (p) => p.symbol, side: (p) => Math.sign(p.qty), qty: (p) => Math.abs(p.qty), value: valueOf, entry: (p) => p.entry, last: (p) => p.last, move: moveOf, pnl: (p) => p.pnl }
const SENT: Record<SentKey, (o: Sent) => Value> = { symbol: (o) => o.symbol, side: (o) => o.side, qty: (o) => o.qty, planned: (o) => o.planned, status: (o) => o.status.toLowerCase(), net: (o) => o.net }
const BOOK: Record<BookKey, (b: Book) => Value> = { name: (b) => b.name, kind: (b) => (b.real ? 0 : 1), capital: (b) => b.capital, pnl: (b) => b.pnl, return: returnOf, open: (b) => b.held.length, state: (b) => b.state }

/** Sorted copies; a row without the value goes last whichever way the sort runs, and equals keep their order. */
function sorted<T>(rows: T[], read: (row: T) => Value, direction: Direction): T[] {
  const way = direction === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = read(a)
    const y = read(b)
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1
    return way * (typeof x === 'string' ? x.localeCompare(String(y), 'en', { numeric: true }) : x - Number(y))
  })
}

const named = (symbol: string, query: string) => symbol.toLowerCase().includes(query.trim().toLowerCase())
const wins = (result: ResultFilter, n: number | undefined) => result === 'all' || (n !== undefined && (result === 'winning' ? n > 0 : n < 0))

export const shownHeld = (held: Held[], f: Filter, sort: Sort<HeldKey>): Held[] =>
  sorted(held.filter((p) => named(p.symbol, f.query) && (f.side === 'all' || p.qty > 0 === (f.side === 'long')) && wins(f.result, p.pnl)), HELD[sort.key], sort.direction)

export const shownSent = (sent: Sent[], f: Filter, sort: Sort<SentKey>): Sent[] =>
  sorted(sent.filter((o) => named(o.symbol, f.query) && (f.side === 'all' || (o.side === 'buy') === (f.side === 'long')) && wins(f.result, o.net)), SENT[sort.key], sort.direction)

export const shownBooks = (books: Book[], query: string, sort: Sort<BookKey>): Book[] => sorted(books.filter((b) => named(b.name, query)), BOOK[sort.key], sort.direction)

/** A column asked for again turns round; a new one starts with the largest figures, or A for words. */
export function nextSort<K extends string>(now: Sort<K>, key: K, words: readonly K[]): Sort<K> {
  if (now.key === key) return { key, direction: now.direction === 'asc' ? 'desc' : 'asc' }
  return { key, direction: words.includes(key) ? 'asc' : 'desc' }
}
