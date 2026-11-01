// The paper account chosen in the TopBar (UI-SPEC 6.1). Positions, orders, holdings and the
// portfolio always show this account; the choice is remembered in this browser.

import type { Account } from './contract.ts'
import { accounts, useAll, useDerived, useValue } from './live.ts'
import { ValueStore } from './store.ts'
import { fetchAccounts } from './trading.ts'

const KEY = 'pb-account'

function remembered(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined
  } catch {
    return undefined
  }
}

export const selectedAccountId = new ValueStore<string | undefined>(remembered())

export function selectAccount(id: string): void {
  selectedAccountId.set(id)
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Private windows can refuse storage; the choice then lasts for this tab only.
  }
}

/**
 * Reads the user's accounts at sign-in and chooses the first when none of them is chosen yet. The engine opens an
 * account made at sign-in, such as a new guest's, only when it is asked for over REST, so until then the stream
 * carries none of it.
 */
export async function loadAccounts(): Promise<void> {
  const { items } = await fetchAccounts()
  for (const account of items) accounts.set(account.id, account)
  if (items.length > 0 && !items.some((a) => a.id === selectedAccountId.get())) selectAccount(items[0].id)
}

/** The chosen account, or the first one when the remembered account no longer exists. */
export function useSelectedAccount(): Account | undefined {
  const id = useValue(selectedAccountId)
  const list = useAll(accounts)
  return list.find((a) => a.id === id) ?? list[0]
}

/**
 * Only the chosen account's id: equity changes on every tick, so screens that need just the id
 * use this and do not re-render with it.
 */
export function useSelectedAccountId(): string | undefined {
  const id = useValue(selectedAccountId)
  return useDerived(accounts, (list) => (list.find((a) => a.id === id) ?? list[0])?.id)
}
