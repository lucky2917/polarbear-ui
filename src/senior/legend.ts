// The legend agents' paper board: core's Layer 3 writes it as a static file beside the app every few seconds while
// its paper run is on. Each agent trades only rules that passed a test on unseen years, or sits out with the evidence.

import { MISSING } from '../format.ts'

export const BOARD_URL = '/layer3/live.json'
export const STALE_MS = 3 * 60_000

export type Source = { source: string; last: string | null; stale: boolean; detail: string }
export type Card = { id: string; legend: string; kind: string; rule: string; book: string; page: number }
export type PathView = { name: string; markets: string[]; status: Record<string, string>; cards: Card[] }
export type MarketView = { contract: string | null; last: number | null; stale: string[] }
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
}
export type Board = {
  at: string
  agents: AgentView[]
  flow: {
    sources: Source[]
    instruments_last_minute: number
    market: { vix: number | null; nifty_change: number | null; advances: number; declines: number } | null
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

/** null while no paper run has written the board: the app answers a missing file with its own page, not JSON. */
export async function fetchBoard(): Promise<Board | null> {
  const answer = await fetch(BOARD_URL, { cache: 'no-store' })
  if (answer.status === 404) return null
  if (!answer.ok) throw new Error(`board: HTTP ${answer.status}`)
  if ((answer.headers.get('content-type') ?? '').split(';')[0].trim() !== 'application/json') return null
  const board = parseBoard(await answer.json())
  if (!board) throw new Error('board: not a board')
  return board
}

/** The journal line in a few words: what was done, or why nothing was. */
export function describeLine(line: JournalLine): string {
  if (line.kind === 'fill') {
    const what = `${line.action ?? ''} ${line.side === undefined ? '' : line.side > 0 ? 'buy' : 'sell'} ${line.lots ?? ''} ${line.symbol ?? ''}`
    return `${what.replace(/\s+/g, ' ').trim()} at ${line.price ?? MISSING}${line.reason ? `: ${line.reason}` : ''}`
  }
  if (line.kind === 'refused') return `refused ${line.symbol ?? ''}: ${(line.reasons ?? []).join('; ')}`
  return `${line.kind}: ${line.text ?? ''}`
}
