// How a person likes the overview, remembered in this browser only.

import { ValueStore } from '../data/store.ts'

export type Panels = { chart: boolean; side: boolean; figures: boolean; brokers: boolean }
export type Prefs = {
  layout: 'table' | 'tiles'
  rows: 'compact' | 'comfortable'
  chart: 'candles' | 'line'
  /** Amounts are covered, for a screen other people can see; prices and percents stay. */
  hidden: boolean
  panels: Panels
  /** The account the page opens on; without one it opens on real money when a broker reports, else the main agent. */
  account?: string
}

export const DEFAULTS: Prefs = {
  layout: 'table',
  rows: 'compact',
  chart: 'candles',
  hidden: false,
  panels: { chart: true, side: true, figures: true, brokers: true },
}

const KEY = 'pb-overview'

const oneOf = <T extends string>(v: unknown, values: readonly T[], otherwise: T): T => (values.includes(v as T) ? (v as T) : otherwise)
const fields = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Stored settings as far as they can be read: one value from an older version never costs the others. */
export function readPrefs(stored: string | null): Prefs {
  let v: Record<string, unknown>
  try {
    v = fields(JSON.parse(stored ?? '{}'))
  } catch {
    return DEFAULTS
  }
  const panels = fields(v.panels)
  const on = (name: keyof Panels) => (typeof panels[name] === 'boolean' ? panels[name] : DEFAULTS.panels[name])
  return {
    layout: oneOf(v.layout, ['table', 'tiles'], DEFAULTS.layout),
    rows: oneOf(v.rows, ['compact', 'comfortable'], DEFAULTS.rows),
    chart: oneOf(v.chart, ['candles', 'line'], DEFAULTS.chart),
    hidden: v.hidden === true,
    panels: { chart: on('chart'), side: on('side'), figures: on('figures'), brokers: on('brokers') },
    account: typeof v.account === 'string' ? v.account : undefined,
  }
}

function remembered(): Prefs {
  try {
    return readPrefs(localStorage.getItem(KEY))
  } catch {
    return DEFAULTS
  }
}

export const prefs = new ValueStore<Prefs>(remembered())

export function setPrefs(change: Partial<Prefs>): void {
  const next = { ...prefs.get(), ...change }
  prefs.set(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Private windows can refuse storage; the choice then lasts for this tab only.
  }
}
