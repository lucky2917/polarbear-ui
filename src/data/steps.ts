// The live log (design section 9, contract section 1): a streamed action answers one JSON object per line,
// steps and checks while core works, then the result or an error. Only real lines from core are shown.

import { ApiError, readCookie, readJson } from './api.ts'

export type StepState = 'running' | 'done' | 'failed' | 'skipped'

export type StepLine = { type: 'step'; id: string; label?: string; state: StepState; detail?: string }
export type CheckLine = { type: 'check'; label: string; passed: number; total: number }
export type ResultLine = { type: 'result'; body: unknown; spent?: number }
export type ErrorLine = { type: 'error'; status: number; code: string; error: string; balance?: number; cost?: number; feature?: string }
/** What a question paid by effort has spent so far (contract section 10). */
export type UsageLine = { type: 'usage'; spent: number }
/** The question stopped because the next step could not be paid for; it is saved for 24 hours under `resume`. */
export type PausedLine = { type: 'paused'; reason: string; resume: string; spent: number; estimate?: number }
export type LogLine = StepLine | CheckLine | ResultLine | ErrorLine | UsageLine | PausedLine

export type Step = { id: string; label: string; state: StepState; detail?: string; startedT: number; endedT?: number }
export type Check = { label: string; passed: number; total: number }
export type Log = { startedT: number; steps: Step[]; checks: Check[]; spent?: number }

const STATES = new Set<string>(['running', 'done', 'failed', 'skipped'])
const isText = (v: unknown): v is string => typeof v === 'string'
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0

export const emptyLog = (startedT: number): Log => ({ startedT, steps: [], checks: [] })

/** One line of the stream, or undefined for a blank line or a type this UI does not know. Bad JSON throws. */
export function parseLine(text: string): LogLine | undefined {
  if (text.trim() === '') return undefined
  const v = JSON.parse(text) as Record<string, unknown>
  if (typeof v !== 'object' || v === null) throw new SyntaxError('a log line must be an object')
  switch (v.type) {
    case 'step':
      if (!isText(v.id) || !STATES.has(v.state as string)) throw new SyntaxError('a step needs an id and a state')
      return { type: 'step', id: v.id, state: v.state as StepState, label: isText(v.label) ? v.label : undefined, detail: isText(v.detail) ? v.detail : undefined }
    case 'check':
      if (!isText(v.label) || !isCount(v.passed) || !isCount(v.total)) throw new SyntaxError('a check needs a label and counts')
      return { type: 'check', label: v.label, passed: v.passed, total: v.total }
    case 'result':
      return { type: 'result', body: v.body, spent: isCount(v.spent) ? v.spent : undefined }
    case 'usage':
      if (!isCount(v.spent)) throw new SyntaxError('usage needs what was spent')
      return { type: 'usage', spent: v.spent }
    case 'paused':
      if (!isText(v.resume) || !isCount(v.spent)) throw new SyntaxError('a pause needs its resume id and what was spent')
      return { type: 'paused', reason: isText(v.reason) ? v.reason : 'credits', resume: v.resume, spent: v.spent, estimate: isCount(v.estimate) ? v.estimate : undefined }
    case 'error':
      return {
        type: 'error',
        status: typeof v.status === 'number' ? v.status : 0,
        code: isText(v.code) ? v.code : 'unknown',
        error: isText(v.error) ? v.error : '',
        balance: typeof v.balance === 'number' ? v.balance : undefined,
        cost: typeof v.cost === 'number' ? v.cost : undefined,
        feature: isText(v.feature) ? v.feature : undefined,
      }
    default:
      return undefined
  }
}

/**
 * The log after one step or check line. A step's first line names it; later lines for the same id update its
 * state and detail. A line for an unknown id without a label cannot be shown truthfully, so it is dropped.
 */
export function applyLine(log: Log, line: StepLine | CheckLine, now: number): Log {
  if (line.type === 'check') {
    const at = log.checks.findIndex((c) => c.label === line.label)
    const check = { label: line.label, passed: line.passed, total: line.total }
    return { ...log, checks: at < 0 ? [...log.checks, check] : log.checks.map((c, i) => (i === at ? check : c)) }
  }
  const at = log.steps.findIndex((s) => s.id === line.id)
  const ended = line.state === 'running' ? undefined : now
  if (at < 0) {
    if (!line.label) return log
    return { ...log, steps: [...log.steps, { id: line.id, label: line.label, state: line.state, detail: line.detail, startedT: now, endedT: ended }] }
  }
  // A running update replaces the detail ("1 min 15 s so far"); a closing line brings its own or none.
  const detail = line.state === 'running' ? (line.detail ?? log.steps[at].detail) : line.detail
  const steps = log.steps.map((s, i) => (i === at ? { ...s, label: line.label ?? s.label, state: line.state, detail, endedT: ended } : s))
  return { ...log, steps }
}

/** Cuts a stream of text chunks into whole lines; the last call with `end` flushes a final line without a newline. */
export function lineSplitter(): (chunk: string, end?: boolean) => string[] {
  let rest = ''
  return (chunk, end = false) => {
    const parts = (rest + chunk).split('\n')
    rest = end ? '' : parts.pop()!
    return parts
  }
}

/** The stream ended before core sent a result or an error; nothing was charged (design section 9). */
export class StreamCut extends Error {}

/** A refusal the engine sent as the stream's last line, with its 402 and 403 fields when there are any. */
function refusal(line: ErrorLine): ApiError {
  return new ApiError(line.status, { code: line.code, message: line.error, balance: line.balance, cost: line.cost, feature: line.feature })
}

/** The question ran out of credits partway; `resume` continues it from the same step once there are more. */
export class Paused extends Error {
  readonly resume: string
  readonly spent: number
  readonly estimate?: number

  constructor(line: PausedLine) {
    super('Paused: you are out of credits.')
    this.resume = line.resume
    this.spent = line.spent
    this.estimate = line.estimate
  }
}

/** A session that ended mid-stream (401) or a broken CSRF pair goes back to sign in (UI-SPEC 8a). */
export function sessionEnded(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.code === 'csrf')
}

/**
 * Sends a spending action with `Accept: application/x-ndjson` and reads the answer as it streams, telling
 * `onLog` every change. An engine or route that does not stream answers as JSON, which is read as before.
 * Resuming a paused question passes the log so far as `from`, and its new lines continue it.
 */
export async function postStreamed<T>(path: string, body: unknown, onLog: (log: Log) => void, from?: Log): Promise<T> {
  try {
    return await readStream<T>(path, body, onLog, from)
  } catch (error) {
    if (sessionEnded(error)) location.assign('/signin?error=session_ended')
    throw error
  }
}

async function readStream<T>(path: string, body: unknown, onLog: (log: Log) => void, from?: Log): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', 'X-PB-CSRF': readCookie('pb_csrf') },
    body: JSON.stringify(body),
  })
  if (!(res.headers.get('Content-Type') ?? '').includes('application/x-ndjson')) {
    try {
      const body = await readJson<T>(res)
      // Not streamed, the answer carries what it cost, so the log can still say it.
      const spent = (body as { spent?: unknown } | null)?.spent
      if (typeof spent === 'number') onLog({ ...(from ?? emptyLog(Date.now())), spent })
      return body
    } catch (error) {
      // Not streamed, a question that ran out of credits answers 402 `answer_paused` with what a paused line carries.
      const body = error instanceof ApiError && error.code === 'answer_paused' ? error.body : undefined
      if (body && typeof body.resume === 'string' && typeof body.spent === 'number') {
        throw new Paused({ type: 'paused', reason: 'credits', resume: body.resume, spent: body.spent, estimate: typeof body.estimate === 'number' ? body.estimate : undefined })
      }
      throw error
    }
  }
  if (!res.body) throw new StreamCut('The engine sent no answer.')
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  const split = lineSplitter()
  let log = from ?? emptyLog(Date.now())
  onLog(log)
  for (;;) {
    const { value, done } = await reader.read()
    for (const text of split(value ?? '', done)) {
      const line = parseLine(text)
      if (!line) continue
      switch (line.type) {
        case 'result':
          if (line.spent !== undefined) onLog({ ...log, spent: line.spent })
          return line.body as T
        case 'error':
          throw refusal(line)
        case 'paused':
          onLog({ ...log, spent: line.spent })
          throw new Paused(line)
        case 'usage':
          log = { ...log, spent: line.spent }
          break
        default:
          log = applyLine(log, line, Date.now())
      }
      onLog(log)
    }
    if (done) throw new StreamCut('The engine stopped before it answered.')
  }
}
