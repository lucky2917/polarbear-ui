// The legend agents' paper board: core's Layer 3 writes it as a static file beside the app every few seconds while
// its paper run is on. Each agent trades only rules that passed a test on unseen years, or sits out with the evidence.

import { MISSING } from '../format.ts'

export const BOARD_URL = '/layer3/live.json'
export const HEART_URL = '/layer3/heart.json'
export const STALE_MS = 3 * 60_000

export type Source = { source: string; last: string | null; stale: boolean; detail: string }
export type Card = { id: string; legend: string; kind: string; rule: string; book: string; page: number }
export type PathView = { name: string; markets: string[]; status: Record<string, string>; cards: Card[] }
// What a path reads of one market at this moment; donchian20 and range15 are [high, low].
export type Reading = {
  n: number | null
  nr7: boolean | null
  inside: boolean | null
  donchian20: number[] | null
  gap: number | null
  vwap: number | null
  vwap_n: number | null
  range15: number[] | null
  relative_volume: number | null
  iv30: number | null
  iv_rank: number | null
  news: string | null
  next_event: string | null
  banned: boolean
}
export type MarketView = { contract: string | null; last: number | null; stale: string[]; read?: Reading }
export type Holding = { symbol: string; lots: number; units: number; price: number; last: number; pnl: number }
export type JournalLine = {
  at: string
  kind: string
  path: string
  underlying?: string
  symbol?: string
  action?: string
  side?: number
  lots?: number
  price?: number
  charges?: number
  reason?: string
  text?: string
  reasons?: string[]
}
export type AgentView = {
  id: string
  title: string
  capital: number
  plan: string
  evidence: string[]
  trading: boolean
  equity?: number
  today?: number
  charges?: number
  fills?: number
  positions?: Holding[]
  paths?: PathView[]
  markets?: Record<string, MarketView>
  journal?: JournalLine[]
}
export type NewsItem = {
  at: string | null
  source: string
  title: string
  link: string
  names: string[]
  category: string
  direction: number
  size: number
  confirmed: boolean
  published?: string | null
  tone?: [number, number] | null
}
// passed is null while a check has nothing to judge yet, such as the feed's timing before any market opens
export type Check = { name: string; passed: boolean | null; detail: string }
// One open market over the last ten seconds: seconds from the exchange's time to us (median, 99 in 100, longest; each
// read as the upper edge of a 10% bucket), 99 in 100 seconds in our queue, seconds since its last frame, and the
// medians of the last minute, null for a second with no frame.
export type MarketPulse = {
  frames_s: number
  p50_s: number | null
  p99_s: number | null
  max_s: number
  queue_p99_s: number | null
  silent_s: number
  history: (number | null)[]
}
export type BarView = { start: string; open: number; high: number; low: number; close: number; volume: number; frames: number }
// One followed contract from its last raw frame (exchange's time and ours, HH:MM:SS.s) to the measures a path reads.
export type FollowRow = {
  underlying: string
  symbol: string | null
  open: boolean
  frame: { exchange: string; got: string; delay_s: number; last: number; bid: number | null; ask: number | null; volume: number; oi: number } | null
  forming: BarView | null
  bar: BarView | null
  measures: { vwap: number | null; range15: number[] | null; relative_volume: number | null; gap: number | null } | null
  n: number | null
  chain: { forward: number | null; atm_iv: number | null; options: number } | null
  surface: { iv30: number | null; iv_rank: number | null } | null
}
// One contract's last check of our 1-minute bars against the exchange's own candles, or the request's error.
export type CandleCheck = {
  symbol: string
  at: string
  error?: string
  compared?: number
  aligned?: number
  exact?: number
  missing?: number
  worst_pct?: number | null
  volume_ratio?: number | null
}
// Layer 2 seen from inside, counted since the run started.
export type InsideView = {
  at: string
  stages: {
    in: { subscribed: Record<string, number>; frames: Record<string, number>; sources: number; sources_stale: string[]; news: number; seeded: number }
    clean: { resent: number; bad: number; held: number; dropped: number; not_traded: number; late: number }
    build: {
      bars: Record<string, number>
      forming: number
      chains: number
      options: number
      with_iv: number
      daily: number
      intraday: number
      surfaces: number
      signals: Record<string, number>
    }
    read: { items: number; linked: number; material: number; read: number; toned: number; reactions: number }
  }
  check: { passed: boolean | null; detail: string; contracts: CandleCheck[] }
  follow: FollowRow[]
}
// Layer 2's pulse, written every second: busy is the loop thread's share of the second on a CPU (a busy loop starves
// the feed thread); alerts are [since, text] and open now; log is every alert opened today.
export type Heartbeat = {
  at: string
  markets: Record<string, MarketPulse>
  stall_s: number
  busy: number | null
  bad: Record<string, number>
  alerts: [string, string][]
  log: string[]
  checks: Check[]
  inside?: InsideView | null
}
export type Board = {
  at: string
  agents: AgentView[]
  flow: {
    sources: Source[]
    instruments_last_minute: number
    market: {
      vix: number | null
      vix_change?: number | null
      nifty_change: number | null
      advances: number
      declines: number
      nifty_atm_iv?: number | null
    } | null
    checks?: Check[]
    world?: Record<string, [number, number]>
  }
  news: NewsItem[]
  news_read?: number
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** The board, or undefined when the file is not one: only its outline is checked, the rest is shown as sent. */
export function parseBoard(raw: unknown): Board | undefined {
  if (!isObject(raw) || typeof raw.at !== 'string' || !Array.isArray(raw.agents) || !isObject(raw.flow)) return undefined
  if (!raw.agents.every((a) => isObject(a) && typeof a.id === 'string' && typeof a.title === 'string' && Array.isArray(a.evidence))) return undefined
  // news comes from outside feeds: an item without a title, link and names list is dropped, not shown
  const news = Array.isArray(raw.news)
    ? raw.news.filter((n): n is NewsItem => isObject(n) && typeof n.title === 'string' && typeof n.link === 'string' && Array.isArray(n.names))
    : []
  return { ...(raw as unknown as Board), news }
}

export function parseHeart(raw: unknown): Heartbeat | undefined {
  if (!isObject(raw) || typeof raw.at !== 'string' || !isObject(raw.markets) || typeof raw.stall_s !== 'number') return undefined
  if (!Array.isArray(raw.alerts) || !Array.isArray(raw.log) || !Array.isArray(raw.checks) || !isObject(raw.bad)) return undefined
  const i = raw.inside
  // a pulse from an older run has no inside view; one of the wrong shape is left out rather than drawn wrong
  const inside = isObject(i) && typeof i.at === 'string' && isObject(i.stages) && isObject(i.check) && Array.isArray(i.follow) ? i : null
  return { ...(raw as unknown as Heartbeat), inside: inside as InsideView | null }
}

/** null while no paper run has written the file: the app answers a missing file with its own page, not JSON. */
async function fetchRun<T>(url: string, parse: (raw: unknown) => T | undefined): Promise<T | null> {
  const answer = await fetch(url, { cache: 'no-store' })
  if (answer.status === 404) return null
  if (!answer.ok) throw new Error(`${url}: HTTP ${answer.status}`)
  if ((answer.headers.get('content-type') ?? '').split(';')[0].trim() !== 'application/json') return null
  const parsed = parse(await answer.json())
  if (!parsed) throw new Error(`${url}: not the expected shape`)
  return parsed
}

export const fetchBoard = () => fetchRun(BOARD_URL, parseBoard)
export const fetchHeart = () => fetchRun(HEART_URL, parseHeart)

/** The journal line in a few words: what was done, or why nothing was. */
export function describeLine(line: JournalLine): string {
  if (line.kind === 'fill') {
    const what = `${line.action ?? ''} ${line.side === undefined ? '' : line.side > 0 ? 'buy' : 'sell'} ${line.lots ?? ''} ${line.symbol ?? ''}`
    return `${what.replace(/\s+/g, ' ').trim()} at ${line.price ?? MISSING}${line.reason ? `: ${line.reason}` : ''}`
  }
  if (line.kind === 'refused') return `refused ${line.symbol ?? ''}: ${(line.reasons ?? []).join('; ')}`
  return `${line.kind}: ${line.text ?? ''}`
}

export const percent = (v: number | null | undefined) => (v == null ? MISSING : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`)
const fixed = (v: number | null | undefined, digits = 2) => (v == null ? MISSING : v.toFixed(digits))
const span = (pair: number[] | null) => (pair ? `${fixed(pair[1])}-${fixed(pair[0])}` : undefined)
const yesNo = (v: boolean | null) => (v == null ? MISSING : v ? 'yes' : 'no')

/** The values a path decides on for one market, in one line. */
export function describeReading(r: Reading): string {
  return [
    `N ${fixed(r.n)}`,
    `NR7 ${yesNo(r.nr7)}`,
    `inside day ${yesNo(r.inside)}`,
    r.donchian20 && `20-day range ${span(r.donchian20)}`,
    r.gap != null && `gap ${percent(r.gap)}`,
    r.vwap != null && `VWAP ${fixed(r.vwap)}${r.vwap_n != null ? ` (${r.vwap_n > 0 ? '+' : ''}${r.vwap_n.toFixed(2)} N)` : ''}`,
    r.range15 && `first 15 min ${span(r.range15)}`,
    r.relative_volume != null && `volume ${r.relative_volume.toFixed(1)}x usual`,
    r.iv30 != null && `IV30 ${(r.iv30 * 100).toFixed(1)}%${r.iv_rank != null ? ` (rank ${r.iv_rank.toFixed(0)})` : ''}`,
    `news ${r.news ?? MISSING}`,
    r.next_event && `next event: ${r.next_event}`,
    r.banned && 'in the F&O ban',
  ].filter(Boolean).join(' · ')
}

/** FinBERT's read of an item read in full, or nothing before that read. */
export const describeTone = (tone: [number, number] | null | undefined) =>
  tone ? `tone ${tone[0].toFixed(2)} positive, ${tone[1].toFixed(2)} negative` : ''
