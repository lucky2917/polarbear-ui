import { ValueStore } from '../data/store.ts'

/** Whether the command palette (UI-SPEC 7.7) is open; the TopBar search and `/` open it. */
export const paletteOpen = new ValueStore(false)

/** Whether the keyboard shortcut help (UI-SPEC 7.8) is open. */
export const helpOpen = new ValueStore(false)
