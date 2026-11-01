import { readFileSync } from 'node:fs'
import type { AgentConfig, AgentConfigs, AgentDay, AgentDaySummary, AgentList, ApiErrorBody, Page } from '../src/data/contract.ts'
import { isSession } from './models.ts'

// The agent's real journal from a sim run, with a brain note added, and a hand-made skipped day, newest first.
const fixture = (name: string): AgentDay => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const DAYS = [fixture('agent-2026-10-30.json'), fixture('agent-2026-10-29.json')]
const DAY_ROUTE = 'GET /v0/agent/days/'
const MAIN = 'main'
const AGENT_ID = /^[a-z0-9-]{1,32}$/
const MAX_AGENTS = 12
const MAX_NAME = 40
const MIN_CAPITAL = 500_000
const MAX_CAPITAL = 1_000_000_000

const inr = (rupees: number): AgentConfig => ({ id: `inr-${rupees}`, name: `Agent ₹${rupees.toLocaleString('en-IN')}`, capital: rupees * 100 })

/** What the engine serves before the owner saves a list. */
export const DEFAULT_AGENTS: AgentConfig[] = [
  { id: MAIN, name: 'Morning Edge agent', capital: 100_000_000 },
  ...[10_000, 15_000, 25_000, 50_000, 100_000, 250_000, 500_000].map(inr),
]

type Reply = { status: number; body: AgentList | AgentConfigs | Page<AgentDaySummary> | AgentDay | ApiErrorBody }

const badRequest = (message: string): Reply => ({ status: 400, body: { code: 'bad_request', message } })

/** The engine's rules for a saved list, as its plain 400 message. */
function listProblem(items: unknown): string | undefined {
  if (!Array.isArray(items)) return 'items must be a list of agents'
  if (items.length > MAX_AGENTS) return `at most ${MAX_AGENTS} agents`
  const ids = new Set<string>()
  for (const item of items as Partial<AgentConfig>[]) {
    if (typeof item.id !== 'string' || !AGENT_ID.test(item.id)) return 'an agent id must be 1 to 32 characters of a-z, 0-9 and -'
    if (ids.has(item.id)) return `the agent id ${item.id} is used twice`
    ids.add(item.id)
    const name = typeof item.name === 'string' ? item.name.trim() : ''
    if (name.length < 1 || name.length > MAX_NAME) return `an agent name must be 1 to ${MAX_NAME} characters`
    const capital = item.capital ?? NaN
    if (!Number.isInteger(capital) || capital < MIN_CAPITAL || capital > MAX_CAPITAL) return 'an agent capital must be ₹5,000 to ₹1,00,00,000'
  }
  return undefined
}

/**
 * The reply for an agent route, or undefined when the route is not one of them. Only the platform's owner
 * may change the list, as on the engine. It is not kept: a PUT that passes the engine's rules is echoed, so
 * parallel tests never see each other's agents. Agents other than main have not run yet, so their journals
 * are empty.
 */
export function agentRoute(route: string, query: URLSearchParams, body: unknown, owner: boolean): Reply | undefined {
  if (route === 'GET /v0/agent/agents') return { status: 200, body: { items: DEFAULT_AGENTS, editable: owner } }
  if (route === 'PUT /v0/agent/agents') {
    if (!owner) return { status: 403, body: { code: 'forbidden', message: 'Only the owner can change the agents.' } }
    const items = (body as { items?: unknown } | undefined)?.items
    const problem = listProblem(items)
    return problem ? badRequest(problem) : { status: 200, body: { items: items as AgentConfig[] } }
  }
  if (route !== 'GET /v0/agent/days' && !route.startsWith(DAY_ROUTE)) return undefined
  const agent = query.get('agent') ?? MAIN
  if (!AGENT_ID.test(agent)) return badRequest('agent must be 1 to 32 characters of a-z, 0-9 and -')
  const days = agent === MAIN ? DAYS : []
  if (route === 'GET /v0/agent/days') {
    const items = days.map((d) => ({ session: d.session, skipped: d.skipped, orders: d.orders?.length ?? 0, dayPnl: d.close?.dayPnl }))
    return { status: 200, body: { items, next: null } }
  }
  const session = decodeURIComponent(route.slice(DAY_ROUTE.length))
  if (!isSession(session)) return badRequest('session must be a date like 2026-10-30')
  const day = days.find((d) => d.session === session)
  return day ? { status: 200, body: day } : { status: 404, body: { code: 'not_found', message: 'core has not written this yet' } }
}
