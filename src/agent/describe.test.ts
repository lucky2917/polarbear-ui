import { expect, test } from 'vitest'
import { ApiError } from '../data/api.ts'
import type { AgentConfig } from '../data/contract.ts'
import { agentHref, agentStatus, dayFailure, groupDigits, istClock, newAgent, saveFailure, sizeLabel, wholeRupees } from './describe.ts'

test('names the three sizes the agent trades at and shows any other as a percent', () => {
  expect(sizeLabel(1)).toBe('Full')
  expect(sizeLabel(0.5)).toBe('Half')
  expect(sizeLabel(0)).toBe('Stopped')
  expect(sizeLabel(0.25)).toBe('25%')
})

test("reads core's times in IST, with or without an offset, and keeps text it cannot read", () => {
  expect(istClock('2026-10-30T11:02:00+05:30')).toBe('11:02:00')
  expect(istClock('2026-10-30T11:02:00.123456+05:30')).toBe('11:02:00')
  expect(istClock('2026-10-30T05:32:00Z')).toBe('11:02:00')
  expect(istClock('2026-10-30T11:02:00')).toBe('11:02:00')
  expect(istClock('soon')).toBe('soon')
})

test("says why a session's journal is not shown", () => {
  expect(dayFailure(new ApiError(404, { code: 'not_found', message: 'core has not written this yet' }))).toBe(
    'The agent wrote no journal for this session.',
  )
  expect(dayFailure(new ApiError(503, { code: 'core_unavailable', message: "core's file could not be read" }))).toBe(
    "This session's journal could not be read.",
  )
  expect(dayFailure(new ApiError(500, { code: 'internal', message: 'x' }))).toBe('The engine could not answer. Try again.')
  expect(dayFailure(new TypeError('fetch failed'))).toBe('Could not reach the engine.')
})

const MAIN: AgentConfig = { id: 'main', name: 'Morning Edge agent', capital: 100_000_000 }
const SMALL: AgentConfig = { id: 'inr-25000', name: 'Agent ₹25,000', capital: 2_500_000 }

test('writes budgets in whole rupees with Indian digit grouping', () => {
  expect(wholeRupees(100_000_000)).toBe('₹10,00,000')
  expect(wholeRupees(1_000_000_000)).toBe('₹1,00,00,000')
  expect(wholeRupees(500_000)).toBe('₹5,000')
})

test('groups the digits typed or pasted into the budget box and drops everything else', () => {
  expect(groupDigits('2500000')).toBe('25,00,000')
  expect(groupDigits('₹ 25,000.50')).toBe('25,000')
  expect(groupDigits('0050000')).toBe('50,000')
  expect(groupDigits('abc')).toBe('')
  expect(groupDigits('0')).toBe('')
  expect(groupDigits('1234567890')).toBe('1,23,45,678')
})

test('a budget from ₹5,000 to ₹1 crore adds an agent named and keyed by its rupees', () => {
  expect(newAgent('35,00,000', [MAIN, SMALL])).toEqual({ agent: { id: 'inr-3500000', name: 'Agent ₹35,00,000', capital: 350_000_000 } })
  expect(newAgent('5,000', [MAIN])).toEqual({ agent: { id: 'inr-5000', name: 'Agent ₹5,000', capital: 500_000 } })
  expect(newAgent('1,00,00,000', [MAIN])).toEqual({ agent: { id: 'inr-10000000', name: 'Agent ₹1,00,00,000', capital: 1_000_000_000 } })
})

test('refuses a budget out of range, one an agent already trades, and a thirteenth agent', () => {
  const range = { error: 'Enter a budget from ₹5,000 to ₹1 crore.' }
  expect(newAgent('', [MAIN])).toEqual(range)
  expect(newAgent('4,999', [MAIN])).toEqual(range)
  expect(newAgent('1,00,00,001', [MAIN])).toEqual(range)
  expect(newAgent('25,000', [MAIN, SMALL])).toEqual({ error: 'An agent already trades ₹25,000.' })
  expect(newAgent('10,00,000', [MAIN])).toEqual({ error: 'An agent already trades ₹10,00,000.' })
  const twelve = Array.from({ length: 12 }, (_, i) => ({ ...SMALL, id: `inr-${i}` }))
  expect(newAgent('30,000', twelve)).toEqual({ error: 'You can run at most 12 agents. Remove one to add another.' })
})

test("links to an agent's journal, keeping the main agent's original addresses", () => {
  expect(agentHref('main')).toBe('/agent')
  expect(agentHref('main', '2026-10-29')).toBe('/agent?session=2026-10-29')
  expect(agentHref('inr-10000')).toBe('/agent?agent=inr-10000')
  expect(agentHref('inr-10000', '2026-10-30')).toBe('/agent?agent=inr-10000&session=2026-10-30')
})

test("says how an agent's latest session went, or that it has not run", () => {
  expect(agentStatus({ session: '2026-10-30', orders: 24, dayPnl: -138_341 })).toBe('Traded 30 Oct 2026')
  expect(agentStatus({ session: '2026-10-29', orders: 0, skipped: 'no edge file' })).toBe('Skipped 29 Oct 2026')
  expect(agentStatus(undefined)).toBe('Not run yet')
})

test("shows the engine's message when it refuses the list or the user may not change it", () => {
  expect(saveFailure(new ApiError(400, { code: 'bad_request', message: 'at most 12 agents' }))).toBe('at most 12 agents')
  expect(saveFailure(new ApiError(403, { code: 'forbidden', message: 'Only the owner can change the agents.' }))).toBe(
    'Only the owner can change the agents.',
  )
  expect(saveFailure(new ApiError(500, { code: 'internal', message: 'x' }))).toBe('The engine could not answer. Try again.')
  expect(saveFailure(new TypeError('fetch failed'))).toBe('Could not reach the engine.')
})
