import { expect, test } from 'vitest'
import { ApiError } from '../data/api.ts'
import type { Account, AgentAccount, AgentConfig, Order, Position } from '../data/contract.ts'
import {
  addSample,
  agentAccountsFrom,
  agentHref,
  agentTotals,
  agentStatus,
  dayFailure,
  groupDigits,
  isSenior,
  istClock,
  liveState,
  newAgent,
  refusal,
  SAMPLE_MS,
  saveFailure,
  sizeLabel,
  wholeRupees,
} from './describe.ts'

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

test("refuses a budget out of range, one an agent already trades, and an agent past the engine's 24", () => {
  const range = { error: 'Enter a budget from ₹5,000 to ₹1 crore.' }
  expect(newAgent('', [MAIN])).toEqual(range)
  expect(newAgent('4,999', [MAIN])).toEqual(range)
  expect(newAgent('1,00,00,001', [MAIN])).toEqual(range)
  expect(newAgent('25,000', [MAIN, SMALL])).toEqual({ error: 'An agent already trades ₹25,000.' })
  const senior = { id: 'st-inr-25000', name: 'Senior Trader ₹25,000', capital: 2_500_000 }
  expect(newAgent('25,000', [MAIN, senior]), "a Senior Trader slot trades its own way, so its budget is free").toEqual({ agent: { ...SMALL } })
  expect(newAgent('10,00,000', [MAIN])).toEqual({ error: 'An agent already trades ₹10,00,000.' })
  const full = Array.from({ length: 24 }, (_, i) => ({ ...SMALL, id: `inr-${i}` }))
  expect(newAgent('30,000', full)).toEqual({ error: 'You can run at most 24 agents. Remove one to add another.' })
})

test("links to an agent's journal, the main agent without its id, and a Senior Trader slot to its own page", () => {
  expect(agentHref('main')).toBe('/predictions/in-action')
  expect(agentHref('main', '2026-10-29')).toBe('/predictions/in-action?session=2026-10-29')
  expect(agentHref('inr-10000')).toBe('/predictions/in-action?agent=inr-10000')
  expect(agentHref('inr-10000', '2026-10-30')).toBe('/predictions/in-action?agent=inr-10000&session=2026-10-30')
  expect(agentHref('st-inr-10000', '2026-10-30')).toBe('/live-trading')
})

test("tells the Senior Trader's slots by their st- prefix", () => {
  expect(['st-main', 'st-inr-10000', 'main', 'inr-10000', 'first-st'].map(isSenior)).toEqual([true, true, false, false, false])
})

test("says how an agent's latest session went, or that it has not run", () => {
  expect(agentStatus({ session: '2026-10-30', orders: 24, dayPnl: -138_341 })).toBe('Traded 30 Oct 2026')
  expect(agentStatus({ session: '2026-10-29', orders: 0, skipped: 'no edge file' })).toBe('Skipped 29 Oct 2026')
  expect(agentStatus({ session: '2026-11-02', orders: 0 })).toBe('No orders 02 Nov 2026')
  expect(agentStatus(undefined)).toBe('Not run yet')
})

test("a refused order reads as the engine's message, with its code kept for the tooltip and never the raw text", () => {
  expect(refusal(`POST /orders: http 422 b'{"code":"limit_blocked","message":"order value is over the profile\\'s limit"}'`)).toEqual({
    text: "Refused: order value is over the profile's limit",
    code: 'limit_blocked',
  })
  expect(refusal(`POST /orders: http 422 b'{"code":"x","message":"say \\\\"no\\\\""}'`).text).toBe('Refused: say "no"')
  expect(refusal(`POST /orders: http 502 b'Bad Gateway'`)).toEqual({ text: 'Refused by the engine' })
  expect(refusal(`POST /orders: http 422 b'{"code":"limit_blocked"}'`)).toEqual({ text: 'Refused by the engine', code: 'limit_blocked' })
  expect(refusal('timed out')).toEqual({ text: 'Refused by the engine' })
})

test("shows the engine's message when it refuses the list or the user may not change it", () => {
  expect(saveFailure(new ApiError(400, { code: 'bad_request', message: 'at most 12 agents' }))).toBe('at most 12 agents')
  expect(saveFailure(new ApiError(403, { code: 'forbidden', message: 'Only the owner can change the agents.' }))).toBe(
    'Only the owner can change the agents.',
  )
  expect(saveFailure(new ApiError(500, { code: 'internal', message: 'x' }))).toBe('The engine could not answer. Try again.')
  expect(saveFailure(new TypeError('fetch failed'))).toBe('Could not reach the engine.')
})

const ist = (at: string) => Date.parse(`${at}+05:30`)

const LIVE: AgentAccount = {
  agentId: 'inr-25000',
  name: 'Agent ₹25,000',
  capital: 2_500_000,
  accountId: 'acc-25',
  equity: 2_512_000,
  dayPnl: 12_000,
  chargesToday: 1_800,
  openPositions: 8,
  ordersPlaced: 10,
  ordersFilled: 8,
  positions: [],
}

test("an agent's state today: its journal's loss stop or skip first, then its orders and the 15:15 square-off", () => {
  const morning = ist('2026-11-02T10:30:00')
  const lossStop = { at: '2026-11-02T11:42:05', dayPnl: -22_500, closed: ['CIPLA'] }
  expect(liveState(LIVE, { session: '2026-11-02', account: 'a', lossStop }, morning)).toBe('Stopped by its loss limit at 11:42:05')
  expect(liveState(undefined, { session: '2026-11-02', account: 'a', skipped: 'gap check failed' }, morning)).toBe('Skipped today')
  expect(liveState(undefined, null, morning)).toBeUndefined()
  expect(liveState({ ...LIVE, ordersPlaced: 0, ordersFilled: 0, openPositions: 0 }, null, morning)).toBe('Not traded yet today')
  expect(liveState(LIVE, null, morning)).toBe('Trading')
  expect(liveState(LIVE, null, ist('2026-11-02T15:14:59'))).toBe('Trading')
  expect(liveState(LIVE, null, ist('2026-11-02T15:15:00'))).toBe('Squaring off at 15:15')
  expect(liveState({ ...LIVE, openPositions: 0 }, null, ist('2026-11-02T15:20:00'))).toBe('Squared off at 15:15')
})

test('sparkline samples stay 15 s apart with the newest following the latest value, and a new day starts afresh', () => {
  const t0 = ist('2026-11-02T09:20:00')
  let points = addSample([], t0, 100)
  points = addSample(points, t0 + 1_000, 120)
  expect(points).toEqual([{ t: t0, value: 100 }, { t: t0 + 1_000, value: 120 }])
  points = addSample(points, t0 + 5_000, 130)
  expect(points).toEqual([{ t: t0, value: 100 }, { t: t0 + 5_000, value: 130 }])
  points = addSample(points, t0 + SAMPLE_MS, 90)
  expect(points.map((p) => p.value)).toEqual([100, 130, 90])
  expect(addSample(points, t0 + SAMPLE_MS, 95), 'the same answer again changes nothing').toBe(points)
  expect(addSample(points, t0, 95), 'an older answer changes nothing').toBe(points)
  expect(addSample(points, ist('2026-11-03T09:20:00'), 7)).toEqual([{ t: ist('2026-11-03T09:20:00'), value: 7 }])
})

test("an engine without agent accounts: each agent's day from the account named after it, main's named Morning Edge agent", () => {
  const day = ist('2026-11-02T00:00:00')
  const account = (id: string, name: string): Account => ({
    id, name, profile: 'aggressive', startingCapital: 1, equity: 2, cash: 0, usedMargin: 0, availableMargin: 0, dayPnl: 3, totalPnl: 0,
    realisedPnlToday: 0, chargesToday: 4, exposurePct: 0, maxDrawdownPct: 0, tradesTotal: 0, catchingUp: false,
  })
  const position = (accountId: string, symbol: string, qty: number): Position => ({
    accountId, symbol, product: 'intraday', qty, avgPrice: 100, ltp: 101, pnl: qty, dayPnl: qty, realisedPnl: 0,
  })
  const order = (accountId: string, status: Order['status'], createdT: number): Order => ({
    id: `${accountId}-${status}-${createdT}`, accountId, symbol: 'CIPLA', side: 'buy', product: 'intraday', kind: 'market', qty: 1, filledQty: 0,
    validity: 'day', status, createdT, updatedT: createdT,
  })
  const agents: AgentConfig[] = [
    { id: 'main', name: 'The big one', capital: 100_000_000 },
    { id: 'inr-25000', name: 'Agent ₹25,000', capital: 2_500_000 },
    { id: 'inr-50000', name: 'Agent ₹50,000', capital: 5_000_000 },
  ]
  const items = agentAccountsFrom(
    agents,
    [account('a-main', 'Morning Edge agent'), account('a-25', 'Agent ₹25,000'), account('a-other', 'Mine')],
    [position('a-main', 'CIPLA', 36), position('a-main', 'ONGC', 0), position('a-25', 'TCS', -2), position('a-other', 'INFY', 5)],
    [order('a-main', 'filled', day + 1), order('a-main', 'rejected', day + 2), order('a-main', 'filled', day - 1), order('a-25', 'working', day + 3)],
    day,
  )
  expect(items.map((a) => [a.agentId, a.accountId, a.capital, a.equity, a.dayPnl, a.chargesToday, a.openPositions, a.ordersPlaced, a.ordersFilled])).toEqual([
    ['main', 'a-main', 100_000_000, 2, 3, 4, 1, 2, 1],
    ['inr-25000', 'a-25', 2_500_000, 2, 3, 4, 1, 1, 0],
  ])
  expect(items[0].positions).toEqual([{ symbol: 'CIPLA', qty: 36, avgPrice: 100, ltp: 101, pnl: 36 }])
})

test("the agents' day together sums the engine's figures, losses included", () => {
  const agent = (id: string, dayPnl: number, chargesToday: number, ordersPlaced: number, ordersFilled: number): AgentAccount => ({
    agentId: id, name: id, capital: 100_000_00, accountId: `a-${id}`, equity: 100_000_00 + dayPnl, dayPnl, chargesToday,
    openPositions: ordersFilled, ordersPlaced, ordersFilled, positions: [],
  })
  expect(agentTotals([agent('main', -1_383_41, 637_50, 24, 17), agent('inr-10000', 108_09, 7_50, 6, 5)])).toEqual({
    agents: 2, capital: 200_000_00, dayPnl: -1_275_32, charges: 645_00, placed: 30, filled: 22, open: 22,
  })
  expect(agentTotals([])).toMatchObject({ agents: 0, dayPnl: 0, placed: 0 })
})
