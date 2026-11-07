// Streamed answers (contract section 1) and the research engine's warm-up (contract section 5) for the mock.
// The steps carry core's real labels; delays are short so tests stay quick (`MOCK_STEP_MS` scales them).

import type { ServerResponse } from 'node:http'
import type { TradeReport } from '../src/data/contract.ts'
import { formatMoney, formatQty } from '../src/format.ts'

const STEP_MS = Number(process.env.MOCK_STEP_MS ?? 320)
// The real engine wakes in about 250 s; the mock wakes in a few seconds and reports a scaled estimate.
const WAKE_MS = Number(process.env.MOCK_WAKE_MS ?? 9_000)
const REAL_WAKE_S = 250
const UPDATE_MS = Math.max(600, WAKE_MS / 6)

export type Line = Record<string, unknown>
/**
 * A step script: lines with the pause before each, ending in a result or an error line. A `spend` line is not
 * sent: it is a brain call's cost, turned into a `usage` line or, when the budget cannot pay for it, a pause
 * (contract section 10).
 */
export type Script = { pause: number; line: Line }[]

const spend = (credits: number): Script => [{ pause: 0, line: { type: 'spend', credits } }]

const step = (id: string, label: string, detail?: string, pause = 1): Script => [
  { pause: 0, line: { type: 'step', id, label, state: 'running' } },
  { pause, line: { type: 'step', id, state: 'done', ...(detail ? { detail } : {}) } },
]
const check = (label: string, passed: number, total: number): Script => [{ pause: 1, line: { type: 'check', label, passed, total } }]
const result = (body: unknown): Script => [{ pause: 0.5, line: { type: 'result', body } }]
export const errorLine = (status: number, code: string, error: string, extra: Line = {}): Script => [
  { pause: 0.5, line: { type: 'error', status, code, error, ...extra } },
]

/** A question's brain calls cost about 10 credits fast and about 20 with deep thinking. */
export const askScript = (symbol: string, body: unknown, declined: boolean, deep: boolean): Script => [
  ...step('s1', 'Reading your question'),
  ...spend(deep ? 5 : 3),
  ...step('s2', `Looking up daily prices for ${symbol}`, '204 sessions, 1 Jan to 30 Oct 2026', 2),
  ...step('s3', 'Studying the results', undefined, 2),
  ...spend(deep ? 8 : 4),
  ...check('Checking every figure against NSE data', declined ? 3 : 4, 4),
  ...step('s4', declined ? 'Writing the reason' : 'Writing the answer'),
  ...spend(deep ? 7 : 3),
  ...result(body),
]

export const askFailure = (symbol: string, status: number, code: string, message: string): Script => [
  ...step('s1', 'Reading your question'),
  { pause: 0, line: { type: 'step', id: 's2', label: `Looking up daily prices for ${symbol}`, state: 'running' } },
  { pause: 1.5, line: { type: 'step', id: 's2', state: 'failed' } },
  ...errorLine(status, code, message),
]

export const draftScript = (body: unknown, deep: boolean): Script => [
  ...step('s1', 'Reading your idea', undefined, 2),
  ...spend(deep ? 9 : 5),
  ...step('s2', 'Checking that the rule can run', 'it runs on daily NSE prices'),
  ...spend(deep ? 8 : 4),
  ...result(body),
]

export const draftRefusal = (reason: string): Script => [
  ...step('s1', 'Reading your idea', undefined, 2),
  { pause: 0, line: { type: 'step', id: 's2', label: 'Checking that the rule can run', state: 'running' } },
  { pause: 1, line: { type: 'step', id: 's2', state: 'failed', detail: reason } },
  ...errorLine(422, 'rule_invalid', reason),
]

export const backtestScript = (body: unknown): Script => [
  ...step('s1', 'Reading daily NSE prices', '2,572 sessions, 1 Jun 2016 to 30 Oct 2026'),
  ...step('s2', 'Finding entry signals among the 200 most traded stocks each day', '25,560 signals', 2),
  ...step('s3', "Trading each signal at the next session's open, with every charge", '4,194 trades', 2),
  ...step('s4', 'Entering one session late'),
  ...step('s5', 'Scoring the years it was shaped on and the years it never saw'),
  ...step('s6', 'Testing through past market falls of 10% or more', '48 falls'),
  ...result(body),
]

export const backtestRefusal = (reason: string): Script => [
  { pause: 0, line: { type: 'step', id: 's1', label: 'Checking that the rule can run', state: 'running' } },
  { pause: 1, line: { type: 'step', id: 's1', state: 'failed', detail: reason } },
  ...errorLine(422, 'rule_invalid', reason),
]

const count = (n: number, noun: string) => `${formatQty(n)} ${noun}${n === 1 ? '' : 's'}`

/** Core's steps, worded from the report it sends; the findings counted before a free plan's cut, as core found them. */
export function analyseScript(body: TradeReport): Script {
  const open = body.open > 0 ? `, ${formatQty(body.open)} still open` : ''
  return [
    ...step('s1', 'Reading your tradebook', count(body.fills, 'fill')),
    ...step('s2', 'Matching buys and sells into round trips', `${count(body.roundTrips, 'round trip')}${open}`),
    ...step('s3', 'Pricing every charge on each trade', `${formatMoney(body.summary.charges)} in charges`, 2),
    ...step('s4', 'Looking for patterns in how you trade', count(body.findings.length + (body.locked?.findings ?? 0), 'finding')),
    ...result(body),
  ]
}

export const analyseRefusal = (message: string): Script => [
  { pause: 0, line: { type: 'step', id: 's1', label: 'Reading your tradebook', state: 'running' } },
  { pause: 1, line: { type: 'step', id: 's1', state: 'failed', detail: message } },
  ...errorLine(422, 'unreadable_file', message),
]

/** "3 min 52 s", "45 s": how core writes a wait. */
function duration(ms: number): string {
  const s = Math.round(ms / 1000)
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`
}

/** The research engine of one sign-in: asleep, waking for `WAKE_MS` after a wake, then ready. */
export class Brain {
  private wokeAt?: number
  private state: 'asleep' | 'ready' | 'unavailable'

  constructor(state: 'asleep' | 'ready' | 'unavailable' = 'ready') {
    this.state = state
  }

  status(now = Date.now()) {
    if (this.state === 'unavailable') return { state: 'unavailable', etaSeconds: null }
    if (this.wokeAt !== undefined && now - this.wokeAt < WAKE_MS) {
      const left = (WAKE_MS - (now - this.wokeAt)) / WAKE_MS
      return { state: 'waking', etaSeconds: Math.max(15, Math.round(left * REAL_WAKE_S)) }
    }
    if (this.wokeAt !== undefined) this.state = 'ready'
    return { state: this.state, etaSeconds: null }
  }

  wake(now = Date.now()) {
    if (this.state === 'asleep' && this.wokeAt === undefined) this.wokeAt = now
    return this.status(now)
  }

  /** Core's opening step when a question arrives before the engine is ready, with an update every so often. */
  warmUp(now = Date.now()): Script {
    if (this.status(now).state === 'ready') return []
    this.wake(now)
    const until = this.wokeAt! + WAKE_MS
    const lines: Script = [{ pause: 0, line: { type: 'step', id: 'w', label: 'Waking the research engine', state: 'running' } }]
    for (let t = now + UPDATE_MS; t < until; t += UPDATE_MS) {
      lines.push({ pause: UPDATE_MS / STEP_MS, line: { type: 'step', id: 'w', state: 'running', detail: `${duration(t - this.wokeAt!)} so far` } })
    }
    const last = now + Math.floor((until - now) / UPDATE_MS) * UPDATE_MS
    lines.push({ pause: Math.max(0, until - last) / STEP_MS, line: { type: 'step', id: 'w', state: 'done', detail: `ready after ${duration(WAKE_MS)}` } })
    return lines
  }
}

export type Streamed = 'POST /v0/ask' | 'POST /v0/strategies/draft' | 'POST /v0/strategies/backtest' | 'POST /v0/trades/analyse'

type Reply = { status: number; body?: unknown }

const failure = (reply: Reply) => reply.body as { code: string; message: string }

const deep = (body: unknown) => (body as { thinking?: unknown } | undefined)?.thinking === true

/** The symbol a question is about, for the step that looks it up: the first word in capitals, else RELIANCE. */
function symbolIn(body: unknown): string {
  const question = String((body as { question?: unknown } | undefined)?.question ?? '')
  return question.match(/\b[A-Z][A-Z&-]{1,15}\b/)?.[0] ?? 'RELIANCE'
}

/**
 * The lines core would stream for a route's reply: its real steps, then the result, or the steps up to the
 * failure and the error line. Questions and drafts first wait for the research engine when it is not ready.
 */
export function scriptFor(route: Streamed, reply: Reply, body: unknown, brain: Brain | undefined): Script {
  const ok = reply.status === 200
  const { code, message } = ok ? { code: '', message: '' } : failure(reply)
  const refuse = () => errorLine(reply.status, code, message)
  switch (route) {
    case 'POST /v0/ask': {
      if (reply.status === 400) return refuse()
      const warm = brain?.warmUp() ?? []
      if (!ok) return [...warm, ...askFailure(symbolIn(body), reply.status, code, message)]
      return [...warm, ...askScript(symbolIn(body), reply.body, (reply.body as { declined?: string }).declined !== undefined, deep(body))]
    }
    case 'POST /v0/strategies/draft': {
      if (reply.status === 400) return refuse()
      const warm = brain?.warmUp() ?? []
      if (code === 'rule_invalid') return [...warm, ...draftRefusal(message)]
      return [...warm, ...(ok ? draftScript(reply.body, deep(body)) : refuse())]
    }
    case 'POST /v0/strategies/backtest':
      if (code === 'rule_invalid') return backtestRefusal(message)
      return ok ? backtestScript(reply.body) : refuse()
    case 'POST /v0/trades/analyse':
      if (code === 'unreadable_file') return analyseRefusal(message)
      return ok ? analyseScript(reply.body as TradeReport) : refuse()
  }
}

/** What the stream does with money: the budget it may spend, then a charge at the end or a saved pause. */
export type Meter = { budget: number; charge: (spent: number) => void; pause: (rest: Script, spent: number) => string }

/** The credits a script's remaining brain calls would cost. */
const estimate = (script: Script) => script.reduce((sum, { line }) => sum + (line.type === 'spend' ? (line.credits as number) : 0), 0)

/**
 * Writes the script as NDJSON, one flushed line at a time. With a meter, each brain call becomes a running
 * `usage` line; a call the budget cannot pay for ends the stream with a `paused` line and saves the rest; the
 * result carries `spent`, which is charged as it goes out. Stops if the browser goes away.
 */
export async function stream(res: ServerResponse, script: Script, meter?: Meter, alreadySpent = 0): Promise<void> {
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache' })
  let spent = alreadySpent
  for (const [i, { pause, line }] of script.entries()) {
    if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause * STEP_MS))
    if (res.destroyed) return
    if (line.type === 'spend') {
      const credits = line.credits as number
      if (meter && spent - alreadySpent + credits > meter.budget) {
        const rest = script.slice(i)
        meter.charge(spent - alreadySpent)
        res.write(`${JSON.stringify({ type: 'paused', reason: 'credits', resume: meter.pause(rest, spent), spent, estimate: estimate(rest) })}\n`)
        break
      }
      spent += credits
      res.write(`${JSON.stringify({ type: 'usage', spent })}\n`)
      continue
    }
    if (line.type === 'result') {
      meter?.charge(spent - alreadySpent)
      res.write(`${JSON.stringify(meter ? { ...line, spent } : line)}\n`)
      continue
    }
    res.write(`${JSON.stringify(line)}\n`)
  }
  res.end()
}
