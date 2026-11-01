import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadAccounts, selectAccount, selectedAccountId } from './accounts.ts'
import type { Account } from './contract.ts'
import { accounts } from './live.ts'

const account = (id: string): Account => ({
  id, name: id, profile: 'balanced', startingCapital: 1, equity: 1, cash: 0, usedMargin: 0, availableMargin: 0, dayPnl: 0, totalPnl: 0,
  realisedPnlToday: 0, chargesToday: 0, exposurePct: 0, maxDrawdownPct: 0, tradesTotal: 0, catchingUp: false,
})

const saved = vi.hoisted(() => new Map<string, string>())
const storage = vi.hoisted(() => ({ getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) }))
// The choice is read from storage as the module loads, so the stand-in is in place before it does.
vi.hoisted(() => vi.stubGlobal('localStorage', storage))

function engineHas(items: Account[]) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items, next: null })))
}

beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', storage)
  accounts.clear()
  selectedAccountId.set(undefined)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test("a user with no account chosen gets their first, remembered, even before the stream has sent it", async () => {
  engineHas([account('a1'), account('a2')])
  await loadAccounts()
  expect(selectedAccountId.get()).toBe('a1')
  expect(saved.get('pb-account')).toBe('a1')
  expect(accounts.list().map((a) => a.id)).toEqual(['a1', 'a2'])
})

test('a chosen account that still exists is kept, and one that does not is replaced by the first', async () => {
  engineHas([account('a1'), account('a2')])
  selectAccount('a2')
  await loadAccounts()
  expect(selectedAccountId.get()).toBe('a2')
  selectAccount('gone')
  await loadAccounts()
  expect(selectedAccountId.get()).toBe('a1')
  expect(saved.get('pb-account')).toBe('a1')
})

test('a user without accounts is left with no choice', async () => {
  engineHas([])
  await loadAccounts()
  expect(selectedAccountId.get()).toBeUndefined()
  expect(saved.size).toBe(0)
})
