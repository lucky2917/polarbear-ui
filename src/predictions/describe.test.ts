import { describe, expect, test } from 'vitest'
import { istToday, lockedDayLine, lockedLine, picksCount, sectorName, showsLive, statusLine, stepSession } from './describe.ts'

describe('stepSession', () => {
  test('skips the weekend both ways', () => {
    expect(stepSession('2026-10-30', 1)).toBe('2026-11-02')
    expect(stepSession('2026-11-02', -1)).toBe('2026-10-30')
    expect(stepSession('2026-10-29', 1)).toBe('2026-10-30')
  })
})

test('istToday turns at IST midnight', () => {
  const istMidnight = 1_793_298_600_000
  expect(istToday(istMidnight - 1)).toBe('2026-10-29')
  expect(istToday(istMidnight)).toBe('2026-10-30')
})

test('sectorName drops the index prefix', () => {
  expect(sectorName('NIFTY PHARMA')).toBe('Pharma')
  expect(sectorName('NIFTY FIN SERVICE')).toBe('Fin Service')
  expect(sectorName('other')).toBe('Other')
  expect(sectorName('NIFTY IT')).toBe('IT')
  expect(sectorName('NIFTY PSU BANK')).toBe('PSU Bank')
  expect(sectorName(undefined)).toBeUndefined()
})

describe('statusLine', () => {
  const call = { madeT: 1_793_331_375_000, model: 'm', dataThrough: '2026-10-29', stocks: 500, buy: [], sell: [], dropped: [] }

  test('gives the time the lists were made', () => {
    expect(statusLine({ session: '2026-10-30', status: 'final', call })).toBe('Final at 09:06:15 after the gap check')
  })

  test("passes core's reason through when the gap check did not run", () => {
    const note = 'not run: NSE pre-open unavailable'
    expect(statusLine({ session: '2026-10-28', status: 'final_unchecked', call: { ...call, gapCheckNote: note } })).toBe(note)
  })
})

test("lockedLine counts a free plan's locked rows in the list's own words", () => {
  expect(lockedLine('buy', 20)).toBe('20 more likely leaders today, with their chances')
  expect(lockedLine('sell', 1)).toBe('1 more likely laggard today, with their chances')
})

test("the lists show live prices on today's session only, until the official score exists", () => {
  const morning = Date.parse('2026-11-02T10:30:00+05:30')
  expect(showsLive('2026-11-02', morning, false)).toBe(true)
  expect(showsLive('2026-11-02', morning, true)).toBe(false)
  expect(showsLive('2026-10-30', morning, false)).toBe(false)
  expect(showsLive('2026-10-30', morning, true)).toBe(false)
  expect(showsLive('2026-11-02', Date.parse('2026-11-01T23:59:00+05:30'), false), 'a session not yet begun is not today').toBe(false)
})

test("picksCount counts a free plan's locked picks with the shown ones", () => {
  const call = { madeT: 0, model: 'm', dataThrough: '2026-10-29', stocks: 500, buy: [{ symbol: 'A', chance: 0.55 }], sell: [], dropped: [], lockedBuy: 24, lockedSell: 25 }
  expect(picksCount(call)).toEqual({ total: 50, words: 'picks from 500 stocks: 25 likely leaders and 25 likely laggards.' })
})

test("lockedDayLine names only the lists with picks locked, in the lists' own words", () => {
  expect(lockedDayLine(20, 20)).toBe('20 more likely leaders and 20 more likely laggards that day, with how each did')
  expect(lockedDayLine(1, 0)).toBe('1 more likely leader that day, with how each did')
})
