import { ApiError } from '../data/api.ts'
import type { StrategyRule, StrategySetup } from '../data/contract.ts'

/** The contract's example, so the page shows something worth running on first load. */
export const EXAMPLE_RULE: StrategyRule = {
  name: 'dip in an uptrend',
  entry: 'close > sma(close, 200) and rsi(2) < 10',
  side: 'long',
  product: 'delivery',
  universeTop: 200,
  holdDays: 5,
  stopPct: 8,
  slots: 10,
  capital: 100_000_000,
  since: '2016-01-01',
  until: '2026-12-31',
}

const BACKTESTER_TEXT = new Map([
  ['core_busy', 'Another backtest is running. Try again in a few seconds.'],
  ['core_timeout', 'The backtest took too long. Try again.'],
  ['core_unavailable', 'The backtester is not available right now.'],
])

/** For the research brain, which drafts rules and answers the Research Desk one request at a time. */
export const BRAIN_TEXT = new Map([
  ['core_busy', 'The research brain is busy with another request. Try again in a minute.'],
  ['core_timeout', 'The research brain took too long. Try again.'],
  ['core_unavailable', 'The research brain is not available right now.'],
])

/** A reason about the rule, idea, question, list or file, shown beside it, or a failure worth retrying. */
export type Failure = { reason: string } | { retry: string }

// Sending the same thing again would fail the same way, so these show the engine's or core's message.
const REASON_CODES = new Set(['rule_invalid', 'bad_request', 'unreadable_file', 'payload_too_large', 'payment_required', 'plan_required', 'conflict'])

export function describeFailure(error: unknown, coreText = BACKTESTER_TEXT): Failure {
  if (!(error instanceof ApiError)) return { retry: 'Could not reach the engine.' }
  if (REASON_CODES.has(error.code)) return { reason: error.message }
  return { retry: coreText.get(error.code) ?? 'The engine could not answer. Try again.' }
}

/** NumberInput's paise mode is fixed point in hundredths, so a 1.5% stop stays exact. */
export const toHundredths = (pct: number | undefined) => (pct === undefined ? undefined : Math.round(pct * 100))
export const fromHundredths = (n: number | undefined) => (n === undefined ? undefined : n / 100)

/** Survivors first, then the rest, each in core's order (strongest first). */
export const playbookOrder = (setups: StrategySetup[]) => [...setups.filter((s) => s.survives), ...setups.filter((s) => !s.survives)]

export function setupStatus(setup: StrategySetup): { label: string; tone: 'aurora' | 'warn' | 'muted' } {
  if (setup.survives) return { label: 'Survives', tone: 'aurora' }
  return setup.discovered ? { label: 'Found, fails later', tone: 'warn' } : { label: 'Not found', tone: 'muted' }
}

/** Why the playbook is not on screen. */
export function playbookFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Could not reach the engine.'
  if (error.status === 404) return 'Core has not built the playbook yet.'
  if (error.code === 'core_unavailable') return 'The playbook could not be read.'
  return 'The engine could not answer. Try again.'
}
