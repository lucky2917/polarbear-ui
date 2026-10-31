import { readFileSync } from 'node:fs'
import type { AgentDay, AgentDaySummary, ApiErrorBody, Page } from '../src/data/contract.ts'
import { isSession } from './models.ts'

// The agent's real journal from a sim run, with a brain note added, and a hand-made skipped day, newest first.
const fixture = (name: string): AgentDay => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const DAYS = [fixture('agent-2026-10-30.json'), fixture('agent-2026-10-29.json')]
const DAY_ROUTE = 'GET /v0/agent/days/'

type Reply = { status: number; body: Page<AgentDaySummary> | AgentDay | ApiErrorBody }

/** The reply for an agent journal route, or undefined when the route is not one of them. */
export function agentRoute(route: string): Reply | undefined {
  if (route === 'GET /v0/agent/days') {
    const items = DAYS.map((d) => ({ session: d.session, skipped: d.skipped, orders: d.orders?.length ?? 0, dayPnl: d.close?.dayPnl }))
    return { status: 200, body: { items, next: null } }
  }
  if (!route.startsWith(DAY_ROUTE)) return undefined
  const session = decodeURIComponent(route.slice(DAY_ROUTE.length))
  if (!isSession(session)) return { status: 400, body: { code: 'bad_request', message: 'session must be a date like 2026-10-30' } }
  const day = DAYS.find((d) => d.session === session)
  return day ? { status: 200, body: day } : { status: 404, body: { code: 'not_found', message: 'core has not written this yet' } }
}
