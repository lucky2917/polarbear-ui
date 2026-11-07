import { afterEach, expect, test, vi } from 'vitest'
import { fetchAgentAccounts } from './trading.ts'

afterEach(() => vi.unstubAllGlobals())

function engineAnswers(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
  vi.stubGlobal('document', { cookie: '' })
}

test("a plan without liveAgents gets the engine's counts, and only counts that read as whole numbers", async () => {
  engineAnswers(403, { code: 'plan_required', message: 'Live AI trading is part of Pro.', feature: 'liveAgents', agents: 8, ordersToday: 102 })
  expect(await fetchAgentAccounts()).toEqual({ state: 'locked', agents: 8, ordersToday: 102 })
  engineAnswers(403, { code: 'plan_required', message: 'x', feature: 'liveAgents', agents: '8', ordersToday: -1 })
  expect(await fetchAgentAccounts()).toEqual({ state: 'locked', agents: undefined, ordersToday: undefined })
  engineAnswers(403, { code: 'forbidden', message: 'x' })
  expect(await fetchAgentAccounts()).toEqual({ state: 'failed' })
  engineAnswers(404, { code: 'not_found', message: 'x' })
  expect(await fetchAgentAccounts()).toEqual({ state: 'missing' })
})
