import { ApiError } from '../data/api.ts'
import type { Account, AgentAccount, AgentConfig, AgentDay, AgentDaySummary, Order, Point, Position } from '../data/contract.ts'
import { istDayStart } from '../data/live.ts'
import { MAIN_AGENT } from '../data/trading.ts'
import { formatQty, formatSession, formatShare, formatTime } from '../format.ts'

/** The engine's limits on the agent list, budgets in rupees. */
export const MIN_BUDGET = 5_000
export const MAX_BUDGET = 1_00_00_000
export const MAX_AGENTS = 24

/** The AI Trader's budget slots, which the engine lists among the agents with ids starting `st-`. */
export const isSenior = (id: string) => id.startsWith('st-')

/**
 * An agent's name as the screens say it. The engine still stores the AI Trader under its first name; only what is shown
 * changes, since the owner's list is saved back whole under the stored names.
 */
export const agentName = (stored: string) => stored.replace('Senior Trader', 'AI Trader').replace(/^Morning Edge agent$/, 'Morning Edge')

const SIZES = new Map([[1, 'Full'], [0.5, 'Half'], [0, 'Stopped']])

/** The agent's position size for the day; a size core adds later shows as a percent. */
export const sizeLabel = (size: number) => SIZES.get(size) ?? formatShare(size, 0)

/** Core's ISO time as an instant, NaN when it does not parse; core writes IST when it leaves the offset out. */
export const istInstant = (at: string) => Date.parse(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(at) ? at : `${at}+05:30`)

/** Core's ISO time as IST `HH:mm:ss`. Text that does not parse is shown as sent. */
export function istClock(at: string): string {
  const ms = istInstant(at)
  return Number.isNaN(ms) ? at : formatTime(ms)
}

/** Why the agent list was not saved: the engine's own message for a list it refuses or a user who may not change it. */
export function saveFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Could not reach the engine.'
  return error.status === 400 || error.status === 403 ? error.message : 'The engine could not answer. Try again.'
}

/** Why one session's journal is not on screen. */
export function dayFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Could not reach the engine.'
  if (error.status === 404) return 'The agent wrote no journal for this session.'
  if (error.code === 'core_unavailable') return "This session's journal could not be read."
  return 'The engine could not answer. Try again.'
}

const REFUSED = 'Refused by the engine'

/**
 * Why the engine refused an agent's order, in words, from core's error text such as
 * `POST /orders: http 422 b'{"code":"limit_blocked","message":"..."}'`. The code is kept for a tooltip; the raw text
 * is never shown.
 */
export function refusal(error: string): { text: string; code?: string } {
  // Core quotes the engine's reply as Python bytes, which escape quotes and backslashes.
  const json = error.slice(error.indexOf('{'), error.lastIndexOf('}') + 1).replace(/\\(['\\])/g, '$1')
  let reply: { code?: unknown; message?: unknown } | null
  try {
    reply = JSON.parse(json)
  } catch {
    return { text: REFUSED }
  }
  const code = typeof reply?.code === 'string' ? reply.code : undefined
  const text = typeof reply?.message === 'string' && reply.message !== '' ? `Refused: ${reply.message}` : REFUSED
  return { text, code }
}

/** Whole rupees with Indian digit grouping: `₹10,00,000`. */
export const wholeRupees = (paise: number) => `₹${formatQty(paise / 100)}`

/** What the budget box shows for typed or pasted text: whole rupees with Indian digit grouping. */
export function groupDigits(text: string): string {
  const digits = text.split('.')[0].replace(/\D/g, '').replace(/^0+/, '').slice(0, String(MAX_BUDGET).length)
  return digits === '' ? '' : formatQty(Number(digits))
}

/** The agent a budget from the box adds to the list, or why it cannot be added. */
export function newAgent(text: string, agents: AgentConfig[]): { agent: AgentConfig } | { error: string } {
  if (agents.length >= MAX_AGENTS) return { error: `You can run at most ${MAX_AGENTS} agents. Remove one to add another.` }
  const rupees = Number(text.replace(/\D/g, ''))
  if (rupees < MIN_BUDGET || rupees > MAX_BUDGET) return { error: 'Enter a budget from ₹5,000 to ₹1 crore.' }
  const agent = { id: `inr-${rupees}`, name: `Agent ${wholeRupees(rupees * 100)}`, capital: rupees * 100 }
  // A second agent at the same budget would trade exactly like the first; a AI Trader slot trades its own way.
  if (agents.some((a) => a.id === agent.id || (!isSenior(a.id) && a.capital === agent.capital))) return { error: `An agent already trades ${wholeRupees(agent.capital)}.` }
  return { agent }
}

/** The Agent page for one agent and session, the main agent without its id; the AI Trader's slots have their own page. */
export function agentHref(agent: string, session?: string): string {
  if (isSenior(agent)) return '/live-trading'
  const params = new URLSearchParams()
  if (agent !== MAIN_AGENT) params.set('agent', agent)
  if (session !== undefined) params.set('session', session)
  const query = params.toString()
  return query ? `/predictions/in-action?${query}` : '/predictions/in-action'
}

/** An agent's latest session, newest first in its journal, in a few words. */
export function agentStatus(latest: AgentDaySummary | undefined): string {
  if (latest === undefined) return 'Not run yet'
  const how = latest.skipped !== undefined ? 'Skipped' : latest.orders === 0 ? 'No orders' : 'Traded'
  return `${how} ${formatSession(latest.session)}`
}

/** The main agent trades the account core opens under this name; every other agent's account carries the agent's name. */
export const MAIN_ACCOUNT = 'Morning Edge agent'

/**
 * The agents' accounts today worked out from the owner's own accounts, positions and orders, for an engine without
 * `GET /v0/agent/accounts`. An agent whose account is not there is left out.
 */
export function agentAccountsFrom(agents: AgentConfig[], accounts: Account[], positions: Position[], orders: Order[], dayStart: number): AgentAccount[] {
  return agents.flatMap((agent) => {
    const name = agent.id === MAIN_AGENT ? MAIN_ACCOUNT : agent.name
    const account = accounts.find((a) => a.name === name)
    if (!account) return []
    const open = positions.filter((p) => p.accountId === account.id && p.qty !== 0)
    const placed = orders.filter((o) => o.accountId === account.id && o.createdT >= dayStart)
    return [{
      agentId: agent.id,
      name: agent.name,
      capital: agent.capital,
      accountId: account.id,
      equity: account.equity,
      dayPnl: account.dayPnl,
      chargesToday: account.chargesToday,
      openPositions: open.length,
      ordersPlaced: placed.length,
      ordersFilled: placed.filter((o) => o.status === 'filled').length,
      positions: open.map(({ symbol, qty, avgPrice, ltp, pnl }) => ({ symbol, qty, avgPrice, ltp, pnl })),
    }]
  })
}

const SQUARE_OFF_MINUTE = 15 * 60 + 15

/** What an agent is doing today, from its account and its journal for the day; the engine squares off at 15:15. */
export function liveState(account: AgentAccount | undefined, journal: AgentDay | null | undefined, asOfT: number): string | undefined {
  if (journal?.lossStop) return `Stopped by its loss limit at ${istClock(journal.lossStop.at)}`
  if (journal?.skipped !== undefined) return 'Skipped today'
  if (account === undefined) return undefined
  if (account.ordersPlaced === 0) return 'Not traded yet today'
  if ((asOfT - istDayStart(asOfT)) / 60_000 >= SQUARE_OFF_MINUTE) return account.openPositions === 0 ? 'Squared off at 15:15' : 'Squaring off at 15:15'
  return 'Trading'
}

/** Sparkline samples stay at least this far apart; the newest one follows the latest value. */
export const SAMPLE_MS = 15_000
// A whole session at one sample each 15 s.
const MAX_SAMPLES = 1_500

/** The day's samples with a new one added; an older or repeated answer changes nothing, and a new day starts afresh. */
export function addSample(points: Point[], t: number, value: number): Point[] {
  const last = points.at(-1)
  if (last && t <= last.t) return points
  if (last && istDayStart(last.t) !== istDayStart(t)) return [{ t, value }]
  const beforeLast = points.at(-2)
  const kept = beforeLast && t - beforeLast.t < SAMPLE_MS ? points.slice(0, -1) : points
  return [...kept, { t, value }].slice(-MAX_SAMPLES)
}

/** The agents' day together: every figure is a sum of the engine's, and the day's P&L is after charges. */
export function agentTotals(items: AgentAccount[]) {
  const sum = (pick: (a: AgentAccount) => number) => items.reduce((total, a) => total + pick(a), 0)
  return {
    agents: items.length,
    capital: sum((a) => a.capital),
    dayPnl: sum((a) => a.dayPnl),
    charges: sum((a) => a.chargesToday),
    placed: sum((a) => a.ordersPlaced),
    filled: sum((a) => a.ordersFilled),
    open: sum((a) => a.openPositions),
  }
}
