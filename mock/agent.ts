import { readFileSync } from 'node:fs'
import type { AgentAccount, AgentAccounts, AgentConfig, AgentConfigs, AgentDay, AgentDaySummary, AgentList, AgentPosition, AgentsLocked, ApiErrorBody, Page } from '../src/data/contract.ts'
import { isSession, LATEST_SESSION, mockEdge, mockMove, mockPrice } from './models.ts'

// The agent's real journal from a sim run, with a brain note added, and a hand-made skipped day, newest first.
const fixture = (name: string): AgentDay => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const DAYS = [fixture('agent-2026-10-30.json'), fixture('agent-2026-10-29.json')]
const DAY_ROUTE = 'GET /v0/agent/days/'
const MAIN = 'main'
const AGENT_ID = /^[a-z0-9-]{1,32}$/
const MAX_AGENTS = 24
const MAX_NAME = 40
const MIN_CAPITAL = 500_000
const MAX_CAPITAL = 1_000_000_000

const inr = (rupees: number): AgentConfig => ({ id: `inr-${rupees}`, name: `Agent ₹${rupees.toLocaleString('en-IN')}`, capital: rupees * 100 })
const senior = (rupees: number): AgentConfig => ({ id: `st-inr-${rupees}`, name: `Senior Trader ₹${rupees.toLocaleString('en-IN')}`, capital: rupees * 100 })
const BUDGETS = [10_000, 15_000, 25_000, 50_000, 100_000, 250_000, 500_000]

/** What the engine serves before the owner saves a list: the Morning Edge agents, then the Senior Trader's slots. */
export const DEFAULT_AGENTS: AgentConfig[] = [
  { id: MAIN, name: 'Morning Edge agent', capital: 100_000_000 },
  ...BUDGETS.map(inr),
  { id: 'st-main', name: 'Senior Trader ₹10 lakh', capital: 100_000_000 },
  ...BUDGETS.map(senior),
]

type Reply = { status: number; body: AgentList | AgentConfigs | AgentAccounts | Page<AgentDaySummary> | AgentDay | ApiErrorBody }

// Orders each default agent placed today and how many the engine refused; the last Morning Edge agent has not traded yet.
const PLACED = [24, 6, 8, 10, 14, 18, 22, 0, 47, 19, 23, 29, 35, 41, 45, 47]
const REFUSED = [7, 1, 1, 2, 2, 3, 4, 0, 3, 2, 2, 3, 3, 3, 3, 3]
const CHARGES_RATE = 0.0009
const PICKS = mockEdge(LATEST_SESSION).call!
let accountsStep = 0

/** D-63: what the agents' live routes tell a plan without liveAgents, counted, with nothing about any stock. */
export const AGENTS_LOCKED: AgentsLocked = {
  code: 'plan_required',
  message: 'Live AI trading is part of Pro.',
  feature: 'liveAgents',
  agents: DEFAULT_AGENTS.length,
  ordersToday: PLACED.reduce((sum, n) => sum + n, 0),
}

/** One agent's account at this step: its filled orders are open positions on the latest lists, alternating leader and laggard. */
function mockAccount(agent: AgentConfig, i: number, step: number): AgentAccount {
  const filled = PLACED[i] - REFUSED[i]
  const positions: AgentPosition[] = Array.from({ length: filled }, (_, k) => {
    const long = k % 2 === 0
    const symbol = (long ? PICKS.buy : PICKS.sell)[Math.floor(k / 2)].symbol
    const avgPrice = mockPrice(symbol)
    const qty = Math.max(1, Math.floor(agent.capital / filled / avgPrice)) * (long ? 1 : -1)
    const ltp = Math.round(avgPrice * (1 + mockMove(symbol, step, long ? 0.004 : -0.003)))
    return { symbol, qty, avgPrice, ltp, pnl: (ltp - avgPrice) * qty }
  })
  const chargesToday = Math.round(agent.capital * CHARGES_RATE * (filled / Math.max(1, PLACED[i])))
  const dayPnl = positions.reduce((sum, p) => sum + p.pnl, 0) - (filled > 0 ? chargesToday : 0)
  return {
    agentId: agent.id,
    name: agent.name,
    capital: agent.capital,
    accountId: `agent-account-${agent.id}`,
    equity: agent.capital + dayPnl,
    dayPnl,
    chargesToday: filled > 0 ? chargesToday : 0,
    openPositions: filled,
    ordersPlaced: PLACED[i],
    ordersFilled: filled,
    positions,
  }
}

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
 * The reply for an agent route, or undefined when the route is not one of them. Only the platform's owner may change
 * the list, as on the engine, and only those who `watch` (the owner, a plan with liveAgents, or anyone with the engine's
 * PB_AGENT_PUBLIC) see the agents' accounts and journals; the accounts are made up here so each refresh moves. The list
 * is not kept: a PUT that passes the engine's rules is echoed, so parallel tests never see each other's agents. Agents
 * other than main have not run yet, so their journals are empty.
 */
export function agentRoute(route: string, query: URLSearchParams, body: unknown, owner: boolean, watch: boolean): Reply | undefined {
  if (route === 'GET /v0/agent/agents') return { status: 200, body: { items: DEFAULT_AGENTS, editable: owner, public: watch } }
  if (route === 'GET /v0/agent/accounts') {
    if (!watch) return { status: 403, body: AGENTS_LOCKED }
    const step = ++accountsStep
    return { status: 200, body: { items: DEFAULT_AGENTS.map((a, i) => mockAccount(a, i, step)), asOfT: Date.now() } }
  }
  if (route === 'PUT /v0/agent/agents') {
    if (!owner) return { status: 403, body: { code: 'forbidden', message: 'Only the owner can change the agents.' } }
    const items = (body as { items?: unknown } | undefined)?.items
    const problem = listProblem(items)
    return problem ? badRequest(problem) : { status: 200, body: { items: items as AgentConfig[] } }
  }
  if (route !== 'GET /v0/agent/days' && !route.startsWith(DAY_ROUTE)) return undefined
  const agent = query.get('agent') ?? MAIN
  if (!AGENT_ID.test(agent)) return badRequest('agent must be 1 to 32 characters of a-z, 0-9 and -')
  const session = route === 'GET /v0/agent/days' ? undefined : decodeURIComponent(route.slice(DAY_ROUTE.length))
  if (session !== undefined && !isSession(session)) return badRequest('session must be a date like 2026-10-30')
  if (!watch) return { status: 403, body: AGENTS_LOCKED }
  const days = agent === MAIN ? DAYS : []
  if (session === undefined) {
    const items = days.map((d) => ({ session: d.session, skipped: d.skipped, orders: d.orders?.length ?? 0, dayPnl: d.close?.dayPnl }))
    return { status: 200, body: { items, next: null } }
  }
  const day = days.find((d) => d.session === session)
  return day ? { status: 200, body: day } : { status: 404, body: { code: 'not_found', message: 'core has not written this yet' } }
}
