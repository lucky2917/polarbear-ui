// The user's watchlists, kept by the engine on the user's row (`GET/PUT /v0/watchlists`).
// A PUT replaces every list, so each change sends them all.

import { request } from './api.ts'
import type { Watchlist, Watchlists } from './contract.ts'
import { ValueStore } from './store.ts'

/** UI-SPEC 7.2. */
export const MAX_LISTS = 10
export const MAX_SYMBOLS = 50

// Shown to a user with no lists yet; saved only once they change it.
const STARTER: Watchlist = {
  name: 'Watchlist 1',
  symbols: ['RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS', 'SBIN', 'BHARTIARTL', 'ITC', 'LT', 'AXISBANK'],
}

export const watchlists = new ValueStore<Watchlist[] | undefined>(undefined)

export async function loadWatchlists(): Promise<void> {
  const { lists } = await request<Watchlists>('GET', '/v0/watchlists')
  watchlists.set(lists.length > 0 ? lists : [STARTER])
}

/** Shows the change at once and puts it back if the engine refuses it. */
export async function saveWatchlists(lists: Watchlist[]): Promise<void> {
  const before = watchlists.get()
  watchlists.set(lists)
  try {
    await request<Watchlists>('PUT', '/v0/watchlists', { lists })
  } catch (error) {
    watchlists.set(before)
    throw error
  }
}
