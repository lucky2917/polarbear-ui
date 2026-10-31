import { describe, expect, test } from 'vitest'
import { apply, holdings, isStale, orders, positions } from './live.ts'
import { KeyedStore } from './store.ts'
import { backoffMs, DOWN_AFTER } from './stream.ts'
import type { Quote } from './contract.ts'

describe('reconnect (UI-SPEC 9.1)', () => {
  test('backs off 0.5, 1, 2, 4, 8 s, then every 8 s, and shows down after five', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([500, 1_000, 2_000, 4_000, 8_000, 8_000, 8_000])
    expect(DOWN_AFTER).toBe(5)
  })
})

describe('KeyedStore', () => {
  test('tells each listener once per frame however many updates arrive', async () => {
    const store = new KeyedStore<number>()
    let infy = 0
    let all = 0
    store.subscribe('INFY', () => infy++)
    store.subscribeAll(() => all++)
    for (let i = 0; i < 100; i++) store.set('INFY', i)
    store.set('TCS', 1)
    expect(infy).toBe(0)
    await new Promise((r) => setTimeout(r, 30))
    expect([infy, all, store.get('INFY')]).toEqual([1, 1, 99])
    const first = store.list()
    expect(store.list()).toBe(first)
    store.delete('TCS')
    expect(store.list()).not.toBe(first)
  })
})

describe('stale prices', () => {
  const q = (engineT: number, delayed?: boolean): Quote => ({
    symbol: 'INFY', ltp: 1, open: 1, high: 1, low: 1, prevClose: 1, volume: 1, exchT: engineT, engineT, delayed,
  })

  test('a delayed price is stale, and an old one only while the market is open', () => {
    expect(isStale(undefined, 'open', 0)).toBe(true)
    expect(isStale(q(0, true), 'closed', 0)).toBe(true)
    expect(isStale(q(0), 'open', 10_001)).toBe(true)
    expect(isStale(q(0), 'open', 9_999)).toBe(false)
    expect(isStale(q(0), 'closed', 1e9)).toBe(false)
  })
})

describe('an account reset', () => {
  test('drops only that account from orders, positions and holdings', () => {
    const order = (id: string, accountId: string) =>
      ({ id, accountId, symbol: 'INFY', side: 'buy', product: 'intraday', kind: 'market', qty: 1, filledQty: 1, validity: 'day', status: 'filled', createdT: 1, updatedT: 1 }) as const
    const position = (accountId: string) => ({ accountId, symbol: 'INFY', product: 'intraday', qty: 1, avgPrice: 100, ltp: 100, pnl: 0, dayPnl: 0, realisedPnl: 0 }) as const
    apply({ type: 'order', order: order('1', 'a') })
    apply({ type: 'order', order: order('2', 'b') })
    apply({ type: 'position', position: position('a') })
    apply({ type: 'position', position: position('b') })
    apply({ type: 'holding', holding: { accountId: 'a', symbol: 'TCS', qty: 2, avgPrice: 100, ltp: 100, pnl: 0, dayChange: 0 } })
    apply({ type: 'reset', accountId: 'a' })
    expect(orders.list().map((o) => o.id)).toEqual(['2'])
    expect(positions.list().map((p) => p.accountId)).toEqual(['b'])
    expect(holdings.list()).toEqual([])
  })
})
