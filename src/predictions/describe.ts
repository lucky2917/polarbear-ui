import type { EdgeCall, EdgeDay, EdgeHistoryKind, EdgeLive, EdgeStatus, SessionScore } from '../data/contract.ts'
import { formatQty, formatTime, sessionWeekday } from '../format.ts'

/** The Morning Edge's two lists by their side on the wire. They are AI predictions, not calls, so they are never labelled buy and sell. */
export const EDGE_LISTS = {
  buy: { title: 'Outperformers', one: 'outperformer', tab: 'Outperform', subtitle: 'expected to beat the market today', owner: "outperformers'" },
  sell: { title: 'Underperformers', one: 'underperformer', tab: 'Underperform', subtitle: 'expected to trail the market today', owner: "underperformers'" },
} as const

/** A history day's kind: backtest days were rebuilt later, live days are the lists as they were published. */
export const HISTORY_KINDS: Record<EdgeHistoryKind, { label: string; tone: 'muted' | 'aurora' }> = {
  backtest: { label: 'Backtest', tone: 'muted' },
  live: { label: 'Live', tone: 'aurora' },
}

export const STATUS_CHIP: Record<EdgeStatus, { label: string; tone: 'aurora' | 'warn' }> = {
  preview: { label: 'Preview', tone: 'warn' },
  final: { label: 'Final', tone: 'aurora' },
  final_unchecked: { label: 'Final, not gap-checked', tone: 'warn' },
  none: { label: 'No lists', tone: 'warn' },
  unreadable: { label: 'Unreadable', tone: 'warn' },
}

export function statusLine(day: EdgeDay): string {
  const made = day.call ? formatTime(day.call.madeT) : ''
  switch (day.status) {
    case 'preview':
      return `${made} lists; final at 09:06:15 after the opening gap check`
    case 'final':
      return `Final at ${made} after the opening gap check`
    case 'final_unchecked':
      return day.call?.gapCheckNote ?? `Made at ${made}, before the gap check existed`
    case 'none':
      return 'No Morning Edge for this session'
    case 'unreadable':
      return 'The lists could not be read; nothing is shown'
  }
}

export const ANALYSIS_TEXT = {
  abstain_stale: 'No analysis: the data is stale',
  abstain_no_data: 'No analysis: not enough data',
  unreadable: 'Analysis unreadable',
  core_busy: 'Our models are working on another stock. Try again in a minute.',
  core_timeout: 'Our models took too long. Try again.',
  core_unavailable: 'Our models are not available right now.',
  unknown_symbol: 'No analysis for this symbol.',
} as const

const SECTOR_ACRONYMS = new Set(['IT', 'FMCG', 'PSU', 'MNC', 'CPSE', 'PSE'])

// Core names sectors by their NIFTY index ("NIFTY PHARMA"); the index name adds nothing here.
export function sectorName(sector: string | undefined): string | undefined {
  if (sector === undefined) return undefined
  return sector
    .replace(/^NIFTY\s+/i, '')
    .split(/\s+/)
    .map((word) => SECTOR_ACRONYMS.has(word.toUpperCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

const DAY_MS = 86_400_000

/** The nearest weekday before or after a session; holidays are not known here. */
export function stepSession(session: string, step: -1 | 1): string {
  let t = Date.parse(`${session}T00:00:00Z`) + step * DAY_MS
  while ([0, 6].includes(new Date(t).getUTCDay())) t += step * DAY_MS
  return new Date(t).toISOString().slice(0, 10)
}

export function istToday(now: number): string {
  return new Date(now + 19_800_000).toISOString().slice(0, 10)
}

/** The lists' live prices belong to today's session only, and give way once the official score exists. */
export const showsLive = (session: string, now: number, scored: boolean) => session === istToday(now) && !scored

export const TOO_FEW_SESSIONS = 20

/** What a free plan's locked rows hold, said exactly (the locked-Pro pattern). */
export function lockedLine(side: keyof typeof EDGE_LISTS, locked: number): string {
  return `${locked} more ${locked === 1 ? EDGE_LISTS[side].one : EDGE_LISTS[side].title.toLowerCase()} today, with their chances`
}

/** The page's headline (D-102): the one number that matters for the session, as the landing opens on its thesis. */
export function headline(edge: EdgeDay, official: SessionScore | undefined, live: EdgeLive | undefined, today: string): { figure?: number; words: string } {
  const day = edge.session === today ? 'today' : `on ${sessionWeekday(edge.session)}`
  if (!edge.call) return { words: edge.status === 'none' ? 'No lists this session.' : 'Nothing to show for this session.' }
  if (official) return { figure: official.netBps, words: `a trade ${day}, after 0.106% of charges` }
  if (live?.netBps !== undefined) {
    const when = edge.session === today ? 'so far today' : `on ${sessionWeekday(edge.session)}, unofficial from live prices`
    return { figure: live.netBps, words: `a trade ${when}, after 0.106% of charges` }
  }
  return { words: edge.session === today ? "Today's picks are in." : `The picks for ${sessionWeekday(edge.session)}.` }
}

/** A session's picks counted, a free plan's locked ones included, for a hero that has no score to show yet. */
export function picksCount(call: EdgeCall): { total: number; words: string } {
  const leaders = call.buy.length + (call.lockedBuy ?? 0)
  const laggards = call.sell.length + (call.lockedSell ?? 0)
  return { total: leaders + laggards, words: `picks from ${formatQty(call.stocks)} stocks: ${formatQty(leaders)} outperformers and ${formatQty(laggards)} underperformers.` }
}

/** What a free plan's locked picks on a past day hold, said exactly. */
export function lockedDayLine(buy: number, sell: number): string {
  const part = (n: number, side: keyof typeof EDGE_LISTS) => `${formatQty(n)} more ${n === 1 ? EDGE_LISTS[side].one : EDGE_LISTS[side].title.toLowerCase()}`
  const parts = [buy > 0 && part(buy, 'buy'), sell > 0 && part(sell, 'sell')].filter(Boolean)
  return `${parts.join(' and ')} that day, with how each did`
}
