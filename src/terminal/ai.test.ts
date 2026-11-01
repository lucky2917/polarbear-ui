import { describe, expect, test } from 'vitest'
import type { Alert, EdgeDay } from '../data/contract.ts'
import { edgeRanks, istDate, moveRisks, nextHourRange, previousDay, rangePlace, rankLabel, rankWords, smartLists, vwap } from './ai.ts'

const pick = (symbol: string) => ({ symbol, chance: 0.55 })
const edge = (session: string, extra = {}): EdgeDay => ({
  session, status: 'final',
  call: { madeT: 0, model: 'x', dataThrough: session, stocks: 500, buy: [pick('TCS'), pick('INFY')], sell: [pick('ITC')], dropped: [] },
  ...extra,
})

describe('AI chips (UI-SPEC 7.2a, D-59)', () => {
  test("today's lists give each symbol its place, and an older session gives none", () => {
    const ranks = edgeRanks(edge('2026-11-02'), '2026-11-02')
    expect(rankLabel(ranks.get('INFY')!)).toBe('Leader 2')
    expect(rankLabel(ranks.get('ITC')!)).toBe('Laggard 1')
    expect(edgeRanks(edge('2026-10-30'), '2026-11-02').size).toBe(0)
  })

  test('a chip explains itself from the list: its place of all the picks, its chance and its share of the money', () => {
    const day = edge('2026-11-02', { lockedBuy: 23 })
    day.call!.buy[1] = { symbol: 'INFY', chance: 0.5523, weight: 0.062 }
    expect(rankWords(edgeRanks(day, '2026-11-02').get('INFY')!)).toBe(
      "2 of 25 likely leaders in today's Morning Edge: a 55.2% chance to beat the 500 most traded stocks today, 6.2% of the leaders' money. AI prediction, not advice.",
    )
    expect(rankWords(edgeRanks(day, '2026-11-02').get('ITC')!)).not.toMatch(/\b(Buy|Sell)\b/)
  })

  test("big-move warnings are today's risk alerts only, newest chance per symbol", () => {
    const alerts: Alert[] = [
      { kind: 'risk', symbol: 'TCS', t: 200, text: '', risk: 0.04 },
      { kind: 'risk', symbol: 'TCS', t: 300, text: '', risk: 0.05 },
      { kind: 'filing', symbol: 'INFY', t: 300, text: '' },
      { kind: 'risk', symbol: 'ITC', t: 50, text: '', risk: 0.06 },
    ]
    expect([...moveRisks(alerts, 100)]).toEqual([['TCS', 0.05]])
  })

  test('smart lists carry the locked counts a free plan does not see, and say plainly when empty', () => {
    const lists = smartLists(edge('2026-11-02', { lockedBuy: 20, lockedSell: 24 }), '2026-11-02', new Map([['SBIN', 0.04]]))
    expect(lists.map((l) => [l.name, l.symbols, l.locked])).toEqual([
      ['Likely leaders', ['TCS', 'INFY'], 20],
      ['Likely laggards', ['ITC'], 24],
      ['Big-move watch', ['SBIN'], 0],
    ])
    expect(smartLists(null, '2026-11-02', new Map())[0]).toMatchObject({ symbols: [], empty: 'No Morning Edge lists for today yet.' })
  })
})

describe('the next hour range (D-61)', () => {
  const analysis = { symbol: 'TCS', status: 'ok' as const, price: 300_000, horizons: [{ minutes: 30, lowPct: -0.3, medianPct: 0, highPct: 0.3 }, { minutes: 60, lowPct: -0.5, medianPct: 0, highPct: 0.4 }], computedT: 0, cached: false }

  test('is the 60-minute 80% range around the analysis price, or nothing for an abstention', () => {
    expect(nextHourRange(analysis)).toEqual({ low: 298_500, high: 301_200 })
    expect(nextHourRange({ ...analysis, status: 'abstain_stale' })).toBeUndefined()
    expect(nextHourRange(undefined)).toBeUndefined()
  })

  test('says where the price sits, in words', () => {
    const range = { low: 298_500, high: 301_200 }
    expect(rangePlace(300_000, range)).toBe('Inside the next hour’s range')
    expect(rangePlace(297_000, range)).toBe('Below the next hour’s range')
    expect(rangePlace(302_000, range)).toBe('Above the next hour’s range')
  })
})

describe('chart levels', () => {
  const t = (iso: string) => Date.parse(iso)

  test('VWAP starts again after the night between sessions', () => {
    const bars = [
      { t: t('2026-10-30T04:00:00Z'), h: 110, l: 90, c: 100, v: 10 },
      { t: t('2026-10-30T04:05:00Z'), h: 130, l: 110, c: 120, v: 30 },
      { t: t('2026-11-02T04:00:00Z'), h: 210, l: 190, c: 200, v: 5 },
      { t: t('2026-11-02T04:05:00Z'), h: 200, l: 200, c: 200, v: 0 },
    ]
    expect(vwap(bars)).toEqual([100, 115, 200, 200])
    expect(vwap([{ t: 0, h: 1, l: 1, c: 1, v: 0 }])).toEqual([undefined])
  })

  test("the previous session is the last daily bar before today's", () => {
    const daily = [
      { t: t('2026-10-29T03:45:00Z'), h: 10, l: 8, c: 9 },
      { t: t('2026-10-30T03:45:00Z'), h: 12, l: 9, c: 11 },
      { t: t('2026-11-02T03:45:00Z'), h: 13, l: 10, c: 12 },
    ]
    expect(previousDay(daily, istDate(t('2026-11-02T05:00:00Z')))).toEqual({ high: 12, low: 9, close: 11 })
    expect(previousDay([], '2026-11-02')).toBeUndefined()
  })
})
