import { describe, expect, test } from 'vitest'
import type { AgentDay, AgentOrder, Trade } from '../data/contract.ts'
import { marksFromFills, markResult, markTitle, markWhy } from './trail.ts'

const fill = (orderId: string, side: 'buy' | 'sell', qty: number, price: number, t: string): Trade => ({
  id: `${orderId}-${qty}`,
  orderId,
  accountId: 'agent',
  symbol: 'TCS',
  side,
  product: 'intraday',
  qty,
  price,
  charges: 100,
  realisedPnl: 0,
  t: Date.parse(t),
  basis: 'live',
})

const FILLS = [
  fill('1105', 'sell', 10, 243350, '2026-11-04T09:35:00Z'),
  fill('1105', 'sell', 66, 243370, '2026-11-04T09:35:00Z'),
  fill('1105', 'sell', 1, 243390, '2026-11-04T09:35:00Z'),
  fill('817', 'buy', 77, 248140, '2026-11-04T03:45:00Z'),
]

const ORDER: AgentOrder = {
  symbol: 'TCS',
  side: 'buy',
  qty: 77,
  price: 248140,
  sector: 'NIFTY IT',
  chance: 0.5523,
  weight: 0.0291,
  rank: 19,
  outcome: { fills: 4, realisedPnl: -367470, charges: 10739, net: -378209 },
}

describe("what our AI did on a stock (D-99)", () => {
  test('one mark per order at its average price, oldest first, the day’s first order opening and the other way closing', () => {
    const [entry, exit] = marksFromFills(FILLS)
    expect(entry).toMatchObject({ orderId: '817', side: 'buy', qty: 77, price: 248140, opens: true, session: '2026-11-04' })
    expect(exit).toMatchObject({ orderId: '1105', side: 'sell', qty: 77, opens: false })
    expect(exit.price).toBe(Math.round((243350 * 10 + 243370 * 66 + 243390) / 77))
  })

  test('each mark says what it did and why, from the journal, never a buy or sell list', () => {
    const [entry, exit] = marksFromFills(FILLS)
    expect(markTitle(entry)).toBe('Bought 77 at ₹2,481.40')
    expect(markTitle(exit)).toBe('Sold 77 at ₹2,433.68')
    expect(markWhy(entry, ORDER, undefined)).toBe(
      "Bought as likely leader 19 in Wed 04 Nov's Morning Edge: a 55.2% chance to beat the 500 most traded stocks that day, with 2.9% of the leaders' money.",
    )
    expect(markWhy(exit, ORDER, undefined)).toBe("Closed before the day's end: the agent's trades are intraday.")
    const stopped = { lossStop: { at: '13:02', dayPnl: -1, closed: ['TCS'] } } as AgentDay
    expect(markWhy(exit, ORDER, stopped)).toBe("Closed early: the agent's loss limit for the day was hit at 13:02.")
    expect(markResult(ORDER)).toBe('TCS that day: ▼ -₹3,782.09 after ₹107.39 of charges.')
    expect(markWhy(entry, undefined, undefined)).toBeUndefined()
  })

  test('a short opens with Sold short and closes with Bought back', () => {
    const [entry, exit] = marksFromFills([fill('1', 'sell', 5, 100000, '2026-11-04T03:45:00Z'), fill('2', 'buy', 5, 99000, '2026-11-04T09:35:00Z')])
    expect(markTitle(entry)).toBe('Sold short 5 at ₹1,000.00')
    expect(markTitle(exit)).toBe('Bought back 5 at ₹990.00')
    expect(markWhy(entry, { ...ORDER, side: 'sell', rank: 1, chance: 0.3738, weight: 0.0282 }, undefined)).toMatch(/^Sold short as likely laggard 1 in Wed 04 Nov's Morning Edge: a 37.4% chance/)
  })
})
