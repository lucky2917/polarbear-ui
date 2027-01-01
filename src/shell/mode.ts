// The two ways to use the same app: Classic, one website-style page per service with Home at `/`, and Terminal, the
// trading terminal at `/cockpit`, which `/` then opens. Classic is everyone's first; the choice is remembered in
// this browser.

import { ValueStore } from '../data/store.ts'

export type Mode = 'classic' | 'cockpit'

const KEY = 'pb-mode'

/** Where each mode starts. */
export const MODE_HOME: Record<Mode, string> = { classic: '/', cockpit: '/cockpit' }

function remembered(): Mode {
  try {
    return localStorage.getItem(KEY) === 'cockpit' ? 'cockpit' : 'classic'
  } catch {
    return 'classic'
  }
}

export const mode = new ValueStore<Mode>(remembered())

export function chooseMode(next: Mode): void {
  mode.set(next)
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Private windows can refuse storage; the choice then lasts for this tab only.
  }
}
