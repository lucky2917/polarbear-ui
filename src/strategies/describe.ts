import { ApiError } from '../data/api.ts'
import type { StrategyReport, StrategyRule, StrategySetup } from '../data/contract.ts'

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

/**
 * Worked examples for someone who has never written a rule (launch plan, section 8): they only fill the idea box. The
 * honest idea is core's surviving gap-up fade, the refused one is a trap from core's builder exam, and the last is the
 * contract's dip in an uptrend, which core's report shows making money before charges and losing it after them.
 */
export const START_HERE = [
  {
    kind: 'An honest idea',
    idea: 'Sell short a stock at the next open after it gaps up more than 3%, and close it the same day.',
    why: 'It uses only prices known before each trade, so the builder writes it as a rule and tests it.',
  },
  {
    kind: 'One it refuses',
    idea: "Buy when tomorrow's open will be higher than today's close.",
    why: "It needs tomorrow's price, which nobody has when they trade, so the builder refuses it and says why.",
  },
  {
    kind: 'Good until charges',
    idea: 'Buy a stock above its 200-day average after a sharp two-day dip, and hold it up to 5 days.',
    why: 'It makes money before charges. Run the backtest to see what is left after them.',
  },
] as const

type Tone = 'up' | 'down' | 'warn' | 'muted'

/**
 * Core's verdict in a word or two, from the words it starts with; core decides, the page only shortens it. A loss is
 * "Doesn't survive charges" only when the trades made money before them. Undefined for a verdict core adds later.
 */
export function plainVerdict(r: Pick<StrategyReport, 'verdict' | 'overall'>): { word: string; tone: Tone } | undefined {
  const head = r.verdict.split(':', 1)[0]
  if (head === 'Holds up') return { word: 'Works', tone: 'up' }
  if (head === 'Does not work') return { word: (r.overall.grossBps ?? 0) > 0 ? "Doesn't survive charges" : 'Loses money', tone: 'down' }
  if (head === 'Not proven') return { word: 'Not proven', tone: 'warn' }
  if (head === 'Too few trades to judge') return { word: 'Too few trades', tone: 'muted' }
  return undefined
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
