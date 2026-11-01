// The engine's live state as the stream delivers it, and the hooks that read it. Only this
// module applies stream messages; screens read through the hooks.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Account, Alert, Candle, Depth, EdgeDay, EdgeScore, FeedStatus, Holding, Msg, NewsItem, Order, Position, Quote, SessionPhase } from './contract.ts'
import { KeyedStore, ValueStore } from './store.ts'
import { stream } from './stream.ts'

export const quotes = new KeyedStore<Quote>()
export const depths = new KeyedStore<Depth>()
export const candles = new KeyedStore<Candle>()
export const orders = new KeyedStore<Order>()
export const positions = new KeyedStore<Position>()
export const holdings = new KeyedStore<Holding>()
export const accounts = new KeyedStore<Account>()
export const feeds = new KeyedStore<FeedStatus>()
export const session = new ValueStore<{ phase: SessionPhase; nextChange: number } | null>(null)
export const news = new ValueStore<NewsItem[]>([])
export const edge = new ValueStore<EdgeDay | null>(null)
export const alerts = new ValueStore<Alert[]>([])
export const edgeScore = new ValueStore<EdgeScore | null>(null)

/** UI-SPEC 7.2: the News tab keeps the newest 500. */
const MAX_NEWS = 500

export const positionKey = (p: Pick<Position, 'accountId' | 'symbol' | 'product'>) => `${p.accountId}|${p.symbol}|${p.product}`
export const holdingKey = (h: Pick<Holding, 'accountId' | 'symbol'>) => `${h.accountId}|${h.symbol}`
export const candleKey = (symbol: string, interval: string) => `${symbol}|${interval}`

/** An account reset clears everything it held; its new balance arrives as an account message. */
function forget(accountId: string): void {
  for (const o of orders.list()) if (o.accountId === accountId) orders.delete(o.id)
  for (const p of positions.list()) if (p.accountId === accountId) positions.delete(positionKey(p))
  for (const h of holdings.list()) if (h.accountId === accountId) holdings.delete(holdingKey(h))
}

export function apply(msg: Msg): void {
  switch (msg.type) {
    case 'quote':
      quotes.set(msg.symbol, msg)
      break
    case 'depth':
      depths.set(msg.symbol, msg)
      break
    case 'candle':
      candles.set(candleKey(msg.symbol, msg.interval), msg)
      break
    case 'order':
      orders.set(msg.order.id, msg.order)
      break
    case 'position':
      // A closed position stays listed for the day with its realised P&L (UI-SPEC 7.2).
      positions.set(positionKey(msg.position), msg.position)
      break
    case 'holding':
      if (msg.holding.qty === 0) holdings.delete(holdingKey(msg.holding))
      else holdings.set(holdingKey(msg.holding), msg.holding)
      break
    case 'account':
      accounts.set(msg.account.id, msg.account)
      break
    case 'reset':
      forget(msg.accountId)
      break
    case 'feed':
      feeds.set(msg.feed.source, msg.feed)
      break
    case 'session':
      session.set({ phase: msg.phase, nextChange: msg.nextChange })
      break
    case 'news': {
      const seen = news.get()
      if (!seen.some((n) => n.id === msg.item.id)) news.set([msg.item, ...seen].slice(0, MAX_NEWS))
      break
    }
    case 'edge':
      edge.set(msg.edge)
      break
    case 'alert':
      alerts.set([msg.alert, ...alerts.get()])
      break
    case 'edge_score':
      edgeScore.set(msg.score)
      break
    case 'snapshot':
      // A snapshot of news or alerts replaces the list; everything else applies item by item.
      if (msg.topics.includes('news')) news.set([])
      if (msg.topics.includes('alerts')) alerts.set([])
      // Oldest first, as the engine sends them: each is put in front of the list.
      for (const item of msg.items.filter((i) => i.type === 'news' || i.type === 'alert')) apply(item)
      for (const item of msg.items.filter((i) => i.type !== 'news' && i.type !== 'alert')) apply(item)
      break
    case 'pong':
    case 'error':
      break
  }
}

stream.onMessage(apply)

/** Follows stream topics while the component is mounted. */
export function useTopics(topics: string[]): void {
  const key = topics.join(',')
  useEffect(() => stream.subscribe(key ? key.split(',') : []), [key])
}

export function useKey<T>(store: KeyedStore<T>, key: string | undefined): T | undefined {
  const subscribe = useCallback((l: () => void) => (key ? store.subscribe(key, l) : () => {}), [store, key])
  const read = useCallback(() => (key ? store.get(key) : undefined), [store, key])
  return useSyncExternalStore(subscribe, read)
}

export function useAll<T>(store: KeyedStore<T>): T[] {
  const subscribe = useCallback((l: () => void) => store.subscribeAll(l), [store])
  const read = useCallback(() => store.list(), [store])
  return useSyncExternalStore(subscribe, read)
}

/** A string or number worked out from a whole store; re-renders only when it changes. */
export function useDerived<T, R extends string | number | undefined>(store: KeyedStore<T>, select: (list: T[]) => R): R {
  const subscribe = useCallback((l: () => void) => store.subscribeAll(l), [store])
  return useSyncExternalStore(subscribe, () => select(store.list()))
}

export function useValue<T>(store: ValueStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}

export const useQuote = (symbol: string | undefined) => useKey(quotes, symbol)

/** Re-renders when any of these symbols' prices change; read them with `quotes.get`. */
export function useQuotesOf(symbols: readonly string[]): void {
  const key = symbols.join(',')
  const subscribe = useCallback(
    (l: () => void) => {
      const offs = key.split(',').map((s) => quotes.subscribe(s, l))
      return () => offs.forEach((off) => off())
    },
    [key],
  )
  const read = useCallback(() => key.split(',').map((s) => quotes.get(s)?.ltp).join(','), [key])
  useSyncExternalStore(subscribe, read)
}

// One shared one-second clock for staleness and "today", started by the first reader.
const clock = new ValueStore(Date.now())
let clockTimer: ReturnType<typeof setInterval> | undefined
function subscribeClock(listener: () => void): () => void {
  clockTimer ??= setInterval(() => clock.set(Date.now()), 1_000)
  return clock.subscribe(listener)
}

/** The time now, updated once a second. */
export function useNow(): number {
  return useSyncExternalStore(subscribeClock, clock.get)
}

const IST_OFFSET_MS = 19_800_000
const DAY_MS = 86_400_000

/** Midnight IST of the day `now` falls in, as epoch milliseconds. */
export function istDayStart(now: number): number {
  return Math.floor((now + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS
}

/** Midnight IST of today, re-rendering only when the day turns. */
export function useIstDay(): number {
  return useSyncExternalStore(subscribeClock, () => istDayStart(clock.get()))
}
export const useDepth = (symbol: string | undefined) => useKey(depths, symbol)

/** UI-SPEC 9.1: a symbol is stale when its price is not live or no tick came for 10 s while open. */
export const STALE_AFTER_MS = 10_000

export function isStale(q: Quote | undefined, phase: SessionPhase | undefined, now: number): boolean {
  if (!q) return true
  if (q.delayed) return true
  return phase === 'open' && now - q.engineT > STALE_AFTER_MS
}
