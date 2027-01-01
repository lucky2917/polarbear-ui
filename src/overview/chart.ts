import type { Bar } from '../data/contract.ts'
import { formatDate, formatTime } from '../format.ts'

export type ChartView = '5m' | '15m' | '1h' | '1d'
// Sessions shown for each intraday size; the day view counts candles instead.
const SESSIONS = { '5m': 1, '15m': 4, '1h': 15 } as const
const DAYS_SHOWN = 90
const TICKS = 5
const LABEL_WIDTH = 92

export function shownBars(bars: Bar[], view: ChartView, dayOf: (t: number) => number): Bar[] {
  if (view === '1d') return bars.slice(-DAYS_SHOWN)
  const days = [...new Set(bars.map((b) => dayOf(b.t)))].slice(-SESSIONS[view])
  return bars.filter((b) => b.t >= (days[0] ?? 0))
}

/** The newest candle follows the live price between two readings of the history. */
export function withLast(bars: Bar[], ltp: number | undefined): Bar[] {
  const last = bars.at(-1)
  if (!last || !ltp) return bars
  return [...bars.slice(0, -1), { ...last, c: ltp, h: Math.max(last.h, ltp), l: Math.min(last.l, ltp) }]
}

/** Round prices inside the range: steps of 1, 2 or 5 times a power of ten, in paise. */
export function priceTicks(low: number, high: number): number[] {
  const raw = (high - low) / TICKS
  if (!(raw > 0)) return [low]
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!)
  const ticks: number[] = []
  for (let p = Math.ceil(low / step) * step; p <= high; p += step) ticks.push(p)
  return ticks
}

export function timeTicks(bars: Bar[], view: ChartView, width: number): { i: number; label: string }[] {
  const every = Math.max(1, Math.ceil(bars.length / Math.max(1, Math.floor(width / LABEL_WIDTH))))
  return bars.flatMap((b, i) => (i % every === Math.floor(every / 2) ? [{ i, label: view === '5m' ? formatTime(b.t).slice(0, 5) : formatDate(b.t).slice(0, 6) }] : []))
}
