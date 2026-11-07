import { readFileSync } from 'node:fs'
import type { Alert, Analysis, ApiErrorBody, EdgeDay, EdgeHistoryDay, EdgeHistoryIndex, EdgeHistoryPick, EdgeHistoryYear, EdgeLive, EdgeLivePick, EdgePick } from '../src/data/contract.ts'

// Fixtures are real polarbear-core output in the engine's shape, every free text marked
// "Mock" (UI-SPEC 10.7). Sessions beyond these are `none`; 27 Oct is `unreadable`.
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))

export const LATEST_SESSION = '2026-10-30'

// Like the engine: a real calendar date, so 2026-02-30 is refused.
export function isSession(value: string): boolean {
  const t = Date.parse(`${value}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(t) && new Date(t).toISOString().startsWith(value)
}

const EDGE_SESSIONS = new Set(['2026-10-30', '2026-10-29', '2026-10-28'])
const ALERT_SESSIONS = new Set(['2026-10-30', '2026-10-23'])

/** What a free plan sees of each list, as on the engine; the rest is counted, not sent. */
export const FREE_PICKS = 5

export function mockEdge(session: string, free = false): EdgeDay {
  if (!EDGE_SESSIONS.has(session)) return { session, status: session === '2026-10-27' ? 'unreadable' : 'none', mock: true }
  const day: EdgeDay = fixture(`edge-${session}.json`)
  if (!free || !day.call) return day
  const { buy, sell } = day.call
  return { ...day, call: { ...day.call, buy: buy.slice(0, FREE_PICKS), sell: sell.slice(0, FREE_PICKS), lockedBuy: buy.length - FREE_PICKS, lockedSell: sell.length - FREE_PICKS } }
}

const GOLDEN = 0.618_033_988_75
const frac = (n: number) => n - Math.floor(n)
const cap = (move: number) => Math.max(-0.2, Math.min(0.2, move))

/** A made-up price in paise for a symbol, the same on every call. */
export function mockPrice(symbol: string): number {
  const seed = [...symbol].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100_003, 7)
  return 20_000 + (seed % 3_000) * 100
}

/** A made-up move since the open that drifts with each step and differs from one step to the next. */
export function mockMove(symbol: string, step: number, lean: number): number {
  const seed = mockPrice(symbol) / 10_000
  return cap(lean + 0.012 * Math.sin(step * 0.9 + seed) + 0.004 * (frac(step * GOLDEN + seed) - 0.5))
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
const round = (n: number, decimals: number) => Number(n.toFixed(decimals))

// Every request is one step, so each refresh shows new figures, as the market would.
let liveStep = 0

type LiveReply = { status: 200; body: EdgeLive & { mock: true } } | { status: 404; body: ApiErrorBody }

/**
 * The live score of a session's lists from made-up moves. The preview session stands for the time before the
 * open and waits; the last pick of each list has no price yet. A free plan gets the top 5 of each list's moves,
 * and the score is still computed on every pick, as on the engine.
 */
export function mockEdgeLive(session: string, now: number): LiveReply {
  const day = mockEdge(session)
  if (!day.call) return { status: 404, body: { code: 'not_found', message: 'Mock: no Morning Edge for this session.' } }
  const step = ++liveStep
  if (day.status === 'preview') {
    return { status: 200, body: { session, asOfT: now, waiting: 'Mock: the market opens at 09:15; the live score starts with its first prices.', byPick: [], mock: true } }
  }
  const price = (side: 'buy' | 'sell', lean: number) => (p: EdgePick, i: number, list: EdgePick[]): EdgeLivePick => {
    if (i === list.length - 1) return { symbol: p.symbol, side, move: null, ltp: null }
    const move = round(mockMove(p.symbol, step, lean), 4)
    return { symbol: p.symbol, side, move, ltp: Math.round(mockPrice(p.symbol) * (1 + move)) }
  }
  const buy = day.call.buy.map(price('buy', 0.004))
  const sell = day.call.sell.map(price('sell', -0.003))
  const moves = (list: EdgeLivePick[]) => list.flatMap((p) => (p.move === null ? [] : [p.move]))
  const average = round(0.002 * Math.sin(step * 0.5), 4)
  const leadersMove = round(mean(moves(buy)), 4)
  const laggardsMove = round(mean(moves(sell)), 4)
  return {
    status: 200,
    body: {
      session,
      asOfT: now,
      picks: buy.length + sell.length,
      priced: moves(buy).length + moves(sell).length,
      universe: 500,
      universePriced: 496,
      netBps: round(((leadersMove - laggardsMove) / 2) * 10_000 - 7, 1),
      leadersMove,
      laggardsMove,
      average,
      leadersBeating: round(mean(moves(buy).map((m) => Number(m > average))), 4),
      laggardsLagging: round(mean(moves(sell).map((m) => Number(m < average))), 4),
      said: 0.5531,
      byPick: [...buy, ...sell],
      mock: true,
    },
  }
}

export function mockAlerts(session: string) {
  return ALERT_SESSIONS.has(session) ? fixture(`alerts-${session}.json`) : { items: [], next: null }
}

export function mockTrackRecord() {
  return fixture('track-record.json')
}

// Real core history trimmed to a few days in the engine's shape, each year summed by kind as core sums it: 2025's
// best day and its worst losing day with gap-check drops (too few for t), 2026's last two backtest days and two
// live days.
const HISTORY_YEARS = new Set(['2025', '2026'])

export function mockEdgeHistory(): EdgeHistoryIndex {
  return fixture('edge-history.json')
}

type HistoryReply = { status: 200; body: EdgeHistoryYear } | { status: 400 | 404; body: ApiErrorBody }

/** What a free plan sees of a past day, as on the engine: its result, each list's top 5 without sector or weight, and no report. */
function freeDay(day: EdgeHistoryDay): EdgeHistoryDay {
  const top = (picks: EdgeHistoryPick[]) => picks.slice(0, FREE_PICKS).map(({ symbol, movePct, vsAveragePct }) => ({ symbol, movePct, vsAveragePct }))
  const more = (picks: EdgeHistoryPick[]) => Math.max(0, picks.length - FREE_PICKS)
  return { ...day, buy: top(day.buy), sell: top(day.sell), lockedBuy: more(day.buy), lockedSell: more(day.sell), dropped: [], report: [] }
}

/** Like the engine: a year that is not four digits is 400, one core has not written 404. */
export function mockEdgeHistoryYear(year: string, free = false): HistoryReply {
  if (!/^\d{4}$/.test(year)) return { status: 400, body: { code: 'bad_request', message: 'a year is four digits, like 2025' } }
  if (!HISTORY_YEARS.has(year)) return { status: 404, body: { code: 'not_found', message: 'Mock: core has not written this yet.' } }
  const file: EdgeHistoryYear = fixture(`edge-history-${year}.json`)
  return { status: 200, body: free ? { ...file, days: file.days.map(freeDay) } : file }
}

type AnalyseReply = { status: 200; body: Analysis } | { status: number; body: ApiErrorBody }

export const CORE_ERRORS: Record<string, [number, ApiErrorBody]> = {
  TCS: [503, { code: 'core_busy', message: 'Mock: core is analysing other stocks.' }],
  INFY: [504, { code: 'core_timeout', message: 'Mock: core took too long.' }],
  WIPRO: [503, { code: 'core_unavailable', message: 'Mock: core could not analyse this stock.' }],
}

const PRO_OUTLOOK = "Morning Edge: this stock's outlook is part of Pro. Free shows it for today's top 5 on each list."

/**
 * Like the engine, a free plan keeps a stock's outlook only for the latest lists' free top 5; any other stock keeps its
 * ranges and risk, and its outlook says it is Pro's, so the lists cannot be rebuilt a stock at a time.
 */
export function mockAnalyse(symbol: string, now: number, free = false): AnalyseReply {
  const error = CORE_ERRORS[symbol]
  if (error) return { status: error[0], body: error[1] }
  const universe = new Set(Object.keys(fixture('universe.json')))
  if (!universe.has(symbol)) return { status: 404, body: { code: 'unknown_symbol', message: 'Mock: no analysis for this symbol.' } }
  const base = { symbol, model: 'chronos2_v2+shock_v2', computedT: now, cached: false, mock: true } as const
  if (symbol === 'HDFCBANK') return { status: 200, body: { ...base, status: 'abstain_stale', asofT: now - 3_600_000 } }
  if (symbol === 'SBIN') return { status: 200, body: { ...base, status: 'abstain_no_data' } }
  const ok: Analysis = { ...fixture('analyse-cipla.json'), symbol, computedT: now, mock: true }
  const shown = mockEdge(LATEST_SESSION, true).call!
  if (!free || [...shown.buy, ...shown.sell].some((p) => p.symbol === symbol)) return { status: 200, body: ok }
  const reasons = ok.reasons?.map((r) => (r.kind === 'outlook' ? { kind: 'outlook', text: PRO_OUTLOOK } : r))
  return { status: 200, body: { ...ok, pBeatMarketToday: undefined, reasons } }
}

const ALERT_DELAY_MIN = 30

/** Contract section 9: a free plan gets alerts once they are 30 minutes old. */
export function gateAlerts<T extends { items: Alert[] }>(page: T, live: boolean, now: number): T & { delayedMinutes?: number } {
  if (live) return page
  return { ...page, items: page.items.filter((a) => now - a.t >= ALERT_DELAY_MIN * 60_000), delayedMinutes: ALERT_DELAY_MIN }
}
