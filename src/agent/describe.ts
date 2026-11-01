import { ApiError } from '../data/api.ts'
import type { AgentConfig, AgentDaySummary } from '../data/contract.ts'
import { MAIN_AGENT } from '../data/trading.ts'
import { formatQty, formatSession, formatShare, formatTime } from '../format.ts'

/** The engine's limits on the agent list, budgets in rupees. */
export const MIN_BUDGET = 5_000
export const MAX_BUDGET = 1_00_00_000
export const MAX_AGENTS = 12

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
  // A second agent at the same budget would trade exactly like the first.
  if (agents.some((a) => a.id === agent.id || a.capital === agent.capital)) return { error: `An agent already trades ${wholeRupees(agent.capital)}.` }
  return { agent }
}

/** The Agent page for one agent and session; the main agent keeps the page's original addresses. */
export function agentHref(agent: string, session?: string): string {
  const params = new URLSearchParams()
  if (agent !== MAIN_AGENT) params.set('agent', agent)
  if (session !== undefined) params.set('session', session)
  const query = params.toString()
  return query ? `/agent?${query}` : '/agent'
}

/** An agent's latest session, newest first in its journal, in a few words. */
export function agentStatus(latest: AgentDaySummary | undefined): string {
  if (latest === undefined) return 'Not run yet'
  return `${latest.skipped === undefined ? 'Traded' : 'Skipped'} ${formatSession(latest.session)}`
}
