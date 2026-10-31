import { ApiError } from '../data/api.ts'
import type { StrategyRule } from '../data/contract.ts'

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

const CORE_TEXT = new Map([
  ['core_busy', 'Another backtest is running. Try again in a few seconds.'],
  ['core_timeout', 'The backtest took too long. Try again.'],
  ['core_unavailable', 'The backtester is not available right now.'],
])

/** A reason about the rule, shown beside the form, or a failure worth retrying. */
export type Failure = { reason: string } | { retry: string }

export function describeFailure(error: unknown): Failure {
  if (!(error instanceof ApiError)) return { retry: 'Could not reach the engine.' }
  if (error.code === 'rule_invalid' || error.code === 'bad_request') return { reason: error.message }
  return { retry: CORE_TEXT.get(error.code) ?? 'The engine could not answer. Try again.' }
}

/** NumberInput's paise mode is fixed point in hundredths, so a 1.5% stop stays exact. */
export const toHundredths = (pct: number | undefined) => (pct === undefined ? undefined : Math.round(pct * 100))
export const fromHundredths = (n: number | undefined) => (n === undefined ? undefined : n / 100)
