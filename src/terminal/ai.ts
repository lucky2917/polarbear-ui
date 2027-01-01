// The cockpit's quiet AI layer (UI-SPEC 7.2a, D-59): chips and smart lists from today's Morning Edge and today's
// alerts only, and the selected symbol's place in core's next-hour range. Never Buy or Sell, never a direction.

import type { Alert, Analysis, EdgeDay } from '../data/contract.ts'

export type EdgeRank = { side: 'leader' | 'laggard'; rank: number; of: number; chance: number; weight?: number }

const IST_OFFSET_MS = 19_800_000

/** Today's IST date, `2026-11-02`. */
export const istDate = (now: number) => new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10)

/** Each symbol's place in today's lists; an older session's lists give no chip. */
export function edgeRanks(edge: EdgeDay | null | undefined, today: string): Map<string, EdgeRank> {
  const ranks = new Map<string, EdgeRank>()
  if (!edge?.call || edge.session !== today) return ranks
  const leaders = edge.call.buy.length + (edge.call.lockedBuy ?? 0)
  const laggards = edge.call.sell.length + (edge.call.lockedSell ?? 0)
  edge.call.buy.forEach((p, i) => ranks.set(p.symbol, { side: 'leader', rank: i + 1, of: leaders, chance: p.chance, weight: p.weight }))
  edge.call.sell.forEach((p, i) => ranks.set(p.symbol, { side: 'laggard', rank: i + 1, of: laggards, chance: p.chance, weight: p.weight }))
  return ranks
}

/** Glass box: how the chip was worked out, from the Morning Edge's own figures. Never Buy or Sell. */
export function rankWords({ side, rank, of, chance, weight }: EdgeRank): string {
  const list = side === 'leader' ? 'outperformers' : 'underperformers'
  const money = weight === undefined ? '' : `, ${(weight * 100).toFixed(1)}% of the ${side === 'leader' ? "outperformers'" : "underperformers'"} money`
  return `${rank} of ${of} ${list} in today's Morning Edge: a ${(chance * 100).toFixed(1)}% chance to beat the 500 most traded stocks today${money}. AI prediction, not advice.`
}

/** "Outperform 3", "Underperform 7". */
export const rankLabel = ({ side, rank }: EdgeRank) => `${side === 'leader' ? 'Outperform' : 'Underperform'} ${rank}`

/** Symbols with a big-move warning today, newest first, each with its latest chance. */
export function moveRisks(alerts: readonly Alert[], todayStart: number): Map<string, number> {
  const risks = new Map<string, number>()
  for (const a of [...alerts].sort((x, y) => y.t - x.t)) {
    if (a.kind === 'risk' && a.t >= todayStart && !risks.has(a.symbol)) risks.set(a.symbol, a.risk ?? 0)
  }
  return risks
}

export type SmartList = { id: 'leaders' | 'laggards' | 'moves'; name: string; tab: string; symbols: string[]; locked: number; empty: string }

/** The read-only lists beside the person's own, built only from engine data. */
export function smartLists(edge: EdgeDay | null | undefined, today: string, risks: Map<string, number>): SmartList[] {
  const call = edge?.session === today ? edge.call : undefined
  return [
    { id: 'leaders', name: 'Outperformers', tab: 'Outperform', symbols: call?.buy.map((p) => p.symbol) ?? [], locked: call?.lockedBuy ?? 0, empty: 'No Morning Edge lists for today yet.' },
    { id: 'laggards', name: 'Underperformers', tab: 'Underperform', symbols: call?.sell.map((p) => p.symbol) ?? [], locked: call?.lockedSell ?? 0, empty: 'No Morning Edge lists for today yet.' },
    { id: 'moves', name: 'Big-move watch', tab: 'Big moves', symbols: [...risks.keys()], locked: 0, empty: 'No big-move warnings today.' },
  ]
}

/** The next hour's 80% range in paise from the analysis price, only for a fresh, working analysis (D-61). */
export function nextHourRange(analysis: Analysis | undefined): { low: number; high: number } | undefined {
  const hour = analysis?.status === 'ok' ? analysis.horizons?.find((h) => h.minutes === 60) : undefined
  if (!hour || analysis?.price === undefined) return undefined
  return { low: Math.round(analysis.price * (1 + hour.lowPct / 100)), high: Math.round(analysis.price * (1 + hour.highPct / 100)) }
}

/** Where a price sits against that range: plain words, never a direction. */
export function rangePlace(ltp: number, range: { low: number; high: number }): string {
  if (ltp < range.low) return 'Below the next hour’s range'
  if (ltp > range.high) return 'Above the next hour’s range'
  return 'Inside the next hour’s range'
}

const SESSION_GAP_MS = 60 * 60_000

/**
 * VWAP from the session's intraday bars (D-60): the running sum of typical price times volume over the running
 * volume, starting again after any gap over an hour (the night between sessions). Undefined until volume trades.
 */
export function vwap(bars: readonly { t: number; h: number; l: number; c: number; v: number }[]): (number | undefined)[] {
  let before = -Infinity
  let pv = 0
  let vol = 0
  return bars.map((b) => {
    if (b.t - before > SESSION_GAP_MS) {
      pv = 0
      vol = 0
    }
    before = b.t
    pv += ((b.h + b.l + b.c) / 3) * b.v
    vol += b.v
    return vol > 0 ? pv / vol : undefined
  })
}

/** The prior session's high, low and close from daily bars: the last bar before today's. */
export function previousDay(daily: readonly { t: number; h: number; l: number; c: number }[], today: string) {
  const before = daily.filter((b) => istDate(b.t) < today)
  const bar = before.at(-1)
  return bar && { high: bar.h, low: bar.l, close: bar.c }
}
