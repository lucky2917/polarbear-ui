// The paper account chosen in the TopBar (UI-SPEC 6.1). Positions, orders, holdings and the
// portfolio always show this account; the choice is remembered in this browser.

import type { Account } from './contract.ts'
import { accounts, useAll, useValue } from './live.ts'
import { ValueStore } from './store.ts'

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

/** The chosen account, or the first one when the remembered account no longer exists. */
export function useSelectedAccount(): Account | undefined {
  const id = useValue(selectedAccountId)
  const list = useAll(accounts)
  return list.find((a) => a.id === id) ?? list[0]
}
