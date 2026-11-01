// Candle history shared by the chart and the sparklines, so a symbol whose row already drew its sparkline opens
// its chart at once instead of waiting behind skeleton bars. A history is kept for a minute; the stream's forming
// bar keeps the chart current in between.

import { request } from './api.ts'
import type { CandleHistory, Interval } from './contract.ts'
import { istDayStart } from './live.ts'

const FRESH_MS = 60_000

type Entry = { at: number; history: Promise<CandleHistory> }
const cache = new Map<string, Entry>()

/** The history for a symbol and interval: the cached one while fresh, else asked for again (one request at a time). */
export function candleHistory(symbol: string, interval: Interval): Promise<CandleHistory> {
  const key = `${symbol}|${interval}`
  const found = cache.get(key)
  if (found && Date.now() - found.at < FRESH_MS) return found.history
  const history = request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(symbol)}?interval=${interval}`)
  cache.set(key, { at: Date.now(), history })
  // A failed answer is not kept, so the next look asks again.
  history.catch(() => cache.get(key)?.history === history && cache.delete(key))
  return history
}

/**
 * The last session's 5-minute closes for a sparkline (D-65), from the history the chart shares, so drawing a row's
 * sparkline also readies its chart.
 */
export function todaysCloses(symbol: string): Promise<number[]> {
  return candleHistory(symbol, '5m')
    .then((h) => {
      const day = istDayStart(h.bars.at(-1)?.t ?? 0)
      return h.bars.filter((b) => istDayStart(b.t) === day).map((b) => b.c)
    })
    .catch(() => [])
}
