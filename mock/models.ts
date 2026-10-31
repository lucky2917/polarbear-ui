import { readFileSync } from 'node:fs'
import type { Analysis, ApiErrorBody, EdgeDay } from '../src/data/contract.ts'

// Fixtures are real polarbear-core output in the engine's shape, every free text marked
// "Mock" (UI-SPEC 10.7). Sessions beyond these are `none`; 27 Oct is `unreadable`.
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))

export const LATEST_SESSION = '2026-10-30'

// Like the engine: a real calendar date, so 2026-02-30 is refused.
export function isSession(value: string): boolean {
  const t = Date.parse(`${value}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(t) && new Date(t).toISOString().startsWith(value)
}

const EDGE_SESSIONS = new Set(['2026-10-30', '2026-10-29', '2026-10-28'])
const ALERT_SESSIONS = new Set(['2026-10-30', '2026-10-23'])

export function mockEdge(session: string): EdgeDay {
  if (EDGE_SESSIONS.has(session)) return fixture(`edge-${session}.json`)
  return { session, status: session === '2026-10-27' ? 'unreadable' : 'none', mock: true }
}

export function mockAlerts(session: string) {
  return ALERT_SESSIONS.has(session) ? fixture(`alerts-${session}.json`) : { items: [], next: null }
}

export function mockTrackRecord() {
  return fixture('track-record.json')
}

type AnalyseReply = { status: 200; body: Analysis } | { status: number; body: ApiErrorBody }

export const CORE_ERRORS: Record<string, [number, ApiErrorBody]> = {
  TCS: [503, { code: 'core_busy', message: 'Mock: core is analysing other stocks.' }],
  INFY: [504, { code: 'core_timeout', message: 'Mock: core took too long.' }],
  WIPRO: [503, { code: 'core_unavailable', message: 'Mock: core could not analyse this stock.' }],
}

export function mockAnalyse(symbol: string, now: number): AnalyseReply {
  const error = CORE_ERRORS[symbol]
  if (error) return { status: error[0], body: error[1] }
  const universe = new Set(Object.keys(fixture('universe.json')))
  if (!universe.has(symbol)) return { status: 404, body: { code: 'unknown_symbol', message: 'Mock: no analysis for this symbol.' } }
  const base = { symbol, model: 'chronos2_v2+shock_v2', computedT: now, cached: false, mock: true } as const
  if (symbol === 'HDFCBANK') return { status: 200, body: { ...base, status: 'abstain_stale', asofT: now - 3_600_000 } }
  if (symbol === 'SBIN') return { status: 200, body: { ...base, status: 'abstain_no_data' } }
  const ok: Analysis = fixture('analyse-cipla.json')
  return { status: 200, body: { ...ok, symbol, computedT: now, mock: true } }
}
