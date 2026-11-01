import { describe, expect, test } from 'vitest'
import edge from '../../../mock/fixtures/edge-2026-10-30.json?raw'
import type { EdgeDay, EdgeLive } from '../../data/contract.ts'
import { buildFunnel } from './funnel.ts'

const EDGE: EdgeDay = JSON.parse(edge)

describe('buildFunnel', () => {
  test("the edge file's facts: ranked stocks, the gap check's drops and both lists in order", () => {
    const f = buildFunnel(EDGE)!
    expect(f.ranked).toBe(500)
    expect(f.dropped).toEqual([{ symbol: 'GALLANTT', side: 'sell', gapPct: -2.95 }, { symbol: 'KRN', side: 'sell', gapPct: -4.99 }])
    expect(f.leaders).toHaveLength(25)
    expect(f.laggards).toHaveLength(25)
    expect(f.leaders[0]).toMatchObject({ symbol: 'CIPLA', chance: 0.5523 })
    expect(f.leaders[0].move).toBeUndefined()
    expect(f.score).toBeUndefined()
    expect([f.lockedLeaders, f.lockedLaggards]).toEqual([0, 0])
  })

  test("a free plan's funnel counts the picks it does not see", () => {
    const free = { ...EDGE, call: { ...EDGE.call!, buy: EDGE.call!.buy.slice(0, 5), sell: EDGE.call!.sell.slice(0, 5), lockedBuy: 20, lockedSell: 20 } }
    const f = buildFunnel(free)!
    expect([f.leaders.length, f.lockedLeaders, f.laggards.length, f.lockedLaggards]).toEqual([5, 20, 5, 20])
  })

  test('the live score flows in, and each pick says whether it is right so far against the 500', () => {
    const live: EdgeLive = {
      session: '2026-10-30',
      asOfT: 1,
      netBps: 12.5,
      leadersMove: 0.004,
      laggardsMove: -0.002,
      average: 0.001,
      leadersBeating: 0.6,
      laggardsLagging: 0.56,
      byPick: [
        { symbol: 'CIPLA', side: 'buy', move: 0.012, ltp: 138_000 },
        { symbol: 'HINDALCO', side: 'buy', move: -0.003, ltp: 88_400 },
        { symbol: 'WSTCSTPAPR', side: 'sell', move: -0.01, ltp: 82_900 },
        { symbol: 'SKYGOLD', side: 'sell', move: null, ltp: null },
      ],
    }
    const f = buildFunnel(EDGE, live)!
    expect(f.leaders.slice(0, 3).map((t) => [t.move, t.right])).toEqual([[0.012, true], [-0.003, false], [undefined, undefined]])
    expect(f.laggards.slice(0, 2).map((t) => [t.move, t.right])).toEqual([[-0.01, true], [undefined, undefined]])
    expect(f.score).toEqual({ netBps: 12.5, leadersMove: 0.004, laggardsMove: -0.002, average: 0.001, leadersBeating: 0.6, laggardsLagging: 0.56, asOfT: 1 })
  })

  test('before the open the score waits with the reason, and a session without lists has no funnel', () => {
    const f = buildFunnel(EDGE, { session: '2026-10-30', asOfT: 1, waiting: 'the market opens at 09:15', byPick: [] })!
    expect(f.score).toBeUndefined()
    expect(f.waiting).toBe('the market opens at 09:15')
    expect(buildFunnel({ session: '2026-11-01', status: 'none' })).toBeUndefined()
  })
})
