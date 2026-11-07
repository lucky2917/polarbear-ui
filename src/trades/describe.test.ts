import { expect, test } from 'vitest'
import { ApiError } from '../data/api.ts'
import { describeFailure } from '../strategies/describe.ts'
import { coverage, findingChip, istStamp, moneySteps, monthWords, TEMPLATE, TEMPLATE_HREF, TRADE_CHECK_TEXT } from './describe.ts'

test('says which dates the file covers, what was read and what is still open', () => {
  expect(coverage({ from: '2026-10-01', to: '2026-10-30', fills: 140, roundTrips: 69, open: 2 })).toBe(
    '01 Oct 2026 to 30 Oct 2026: 140 fills read, 69 round trips, 2 still open.',
  )
  expect(coverage({ from: '2026-10-30', to: '2026-10-30', fills: 2, roundTrips: 1, open: 0 })).toBe('30 Oct 2026: 2 fills read, 1 round trip.')
})

test("shows core's trade times in IST, with or without an offset, and keeps text it cannot read", () => {
  expect(istStamp('2026-10-30T11:11:20')).toBe('30 Oct 2026 11:11:20')
  expect(istStamp('2026-10-30T05:41:20Z')).toBe('30 Oct 2026 11:11:20')
  expect(istStamp('later')).toBe('later')
})

test("gives each finding's tone a chip, and reads a tone it does not know as information", () => {
  expect(findingChip('good')).toEqual({ label: 'Good', tone: 'up' })
  expect(findingChip('warning')).toEqual({ label: 'Warning', tone: 'warn' })
  expect(findingChip('info')).toEqual({ label: 'Info', tone: 'muted' })
  expect(findingChip('constructor')).toEqual({ label: 'Info', tone: 'muted' })
})

test("shows core's reason for a file it cannot read or one too large, and offers a retry otherwise", () => {
  const missing = 'the file needs columns for side, time; a tradebook needs symbol, side, quantity, price and time'
  expect(describeFailure(new ApiError(422, { code: 'unreadable_file', message: missing }), TRADE_CHECK_TEXT)).toEqual({ reason: missing })
  expect(describeFailure(new ApiError(413, { code: 'payload_too_large', message: 'over 2 MB' }), TRADE_CHECK_TEXT)).toEqual({ reason: 'over 2 MB' })
  expect(describeFailure(new ApiError(503, { code: 'core_unavailable', message: 'x' }), TRADE_CHECK_TEXT)).toEqual({
    retry: 'Trade check is not available right now.',
  })
  expect(describeFailure(new TypeError('fetch failed'), TRADE_CHECK_TEXT)).toEqual({ retry: 'Could not reach the engine.' })
})

test('the template has the columns every export needs and two example rows', () => {
  const [header, ...rows] = TEMPLATE.trim().split('\n')
  expect(header).toBe('symbol,side,quantity,price,time')
  expect(rows).toHaveLength(2)
  expect(decodeURIComponent(TEMPLATE_HREF.slice(TEMPLATE_HREF.indexOf(',') + 1))).toBe(TEMPLATE)
})

const summary = { grossPnl: 938_875, charges: 350_292, netPnl: 588_583 }

test('the money goes from before charges, through the charges, to after them', () => {
  expect(moneySteps({ summary, whatIf: [], whatIfNetPnl: -1_349_050 })).toEqual([
    { label: 'Before charges', from: 0, to: 938_875, total: true },
    { label: 'Charges', from: 938_875, to: 588_583, total: false },
    { label: 'After charges', from: 0, to: 588_583, total: true },
  ])
})

test("with Pro's habit replay it goes on to the result without the costly habits' trades", () => {
  const whatIf = [{ id: 'expiry_day', label: 'Options bought on their expiry day', trades: 7, netPnl: -654_735, netPnlWithout: 1_243_318 }]
  expect(moneySteps({ summary, whatIf, whatIfNetPnl: -1_349_050 }).slice(3)).toEqual([
    { label: 'Skip the costly habits', from: 588_583, to: 1_937_633, total: false },
    { label: 'Without them', from: 0, to: 1_937_633, total: true },
  ])
  expect(moneySteps({ summary, whatIf, whatIfNetPnl: null }), 'no total, no replay').toHaveLength(3)
})

test("names core's month in words", () => {
  expect(monthWords('2026-08')).toBe('Aug 2026')
})
