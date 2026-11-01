import { readFileSync } from 'node:fs'
import type { ApiErrorBody, StrategyCheck, StrategyLibrary, StrategyReport } from '../src/data/contract.ts'

// Real polarbear-core answers for the contract's example rule, served whatever rule is sent, and its
// real strategy library run.
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const CHECK: StrategyCheck = fixture('strategy-check.json')
const REPORT: StrategyReport = fixture('strategy-report.json')
const LIBRARY: StrategyLibrary = fixture('library.json')

const FUNCTIONS = 'sma, ema, highest, lowest, std, ref, ret, rsi, atr, macd_hist, bb_upper, bb_lower, gap, volume_ratio'
const MAX_IDEA = 1000

type Reply = { status: number; body: StrategyCheck | StrategyReport | StrategyLibrary | ApiErrorBody }

const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } })

/** The brain's draft is the example rule's check, refused like core when the idea needs tomorrow's price. */
function draft(body: unknown): Reply {
  const idea = (body as { idea?: unknown } | undefined)?.idea
  if (typeof idea !== 'string' || idea.trim() === '' || idea.length > MAX_IDEA) return fail(400, 'bad_request', `idea must be 1 to ${MAX_IDEA} characters`)
  if (/tomorrow/i.test(idea)) return fail(422, 'rule_invalid', "it needs tomorrow's price")
  return { status: 200, body: CHECK }
}

/** The reply for a strategy route, or undefined when the route is not one of them. */
export function strategyRoute(route: string, body: unknown): Reply | undefined {
  if (route === 'GET /v0/strategies/library') return { status: 200, body: LIBRARY }
  if (route === 'POST /v0/strategies/draft') return draft(body)
  if (route !== 'POST /v0/strategies/check' && route !== 'POST /v0/strategies/backtest') return undefined
  const rule = (body as { rule?: { name?: unknown; entry?: unknown } } | undefined)?.rule
  if (typeof rule?.name !== 'string' || typeof rule.entry !== 'string') return fail(400, 'bad_request', 'rule needs a name and an entry')
  if (rule.entry.includes('future')) return fail(422, 'rule_invalid', `'future' is not in the function library: ${FUNCTIONS}`)
  return { status: 200, body: route.endsWith('/check') ? CHECK : REPORT }
}
