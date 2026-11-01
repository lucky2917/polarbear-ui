// The live log (design section 9, contract section 1): a streamed action answers one JSON object per line,
// steps and checks while core works, then the result or an error. Only real lines from core are shown.

import { ApiError, readCookie, readJson } from './api.ts'

export type StepState = 'running' | 'done' | 'failed' | 'skipped'

export type StepLine = { type: 'step'; id: string; label?: string; state: StepState; detail?: string }
export type CheckLine = { type: 'check'; label: string; passed: number; total: number }
export type ResultLine = { type: 'result'; body: unknown }
export type ErrorLine = { type: 'error'; status: number; code: string; error: string; balance?: number; cost?: number }
export type LogLine = StepLine | CheckLine | ResultLine | ErrorLine

export type Step = { id: string; label: string; state: StepState; detail?: string; startedT: number; endedT?: number }
export type Check = { label: string; passed: number; total: number }
export type Log = { startedT: number; steps: Step[]; checks: Check[] }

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
      return { type: 'result', body: v.body }
    case 'error':
      return {
        type: 'error',
        status: typeof v.status === 'number' ? v.status : 0,
        code: isText(v.code) ? v.code : 'unknown',
        error: isText(v.error) ? v.error : '',
        balance: typeof v.balance === 'number' ? v.balance : undefined,
        cost: typeof v.cost === 'number' ? v.cost : undefined,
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

/** A refusal the engine sent as the stream's last line, with its 402 fields when there are any. */
function refusal(line: ErrorLine): ApiError {
  return new ApiError(line.status, { code: line.code, message: line.error, balance: line.balance, cost: line.cost })
}

/** A session that ended mid-stream (401) or a broken CSRF pair goes back to sign in (UI-SPEC 8a). */
export function sessionEnded(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.code === 'csrf')
}

/**
 * Sends a spending action with `Accept: application/x-ndjson` and reads the answer as it streams, telling
 * `onLog` every change. An engine or route that does not stream answers as JSON, which is read as before.
 */
export async function postStreamed<T>(path: string, body: unknown, onLog: (log: Log) => void): Promise<T> {
  try {
    return await readStream<T>(path, body, onLog)
  } catch (error) {
    if (sessionEnded(error)) location.assign('/signin?error=session_ended')
    throw error
  }
}

async function readStream<T>(path: string, body: unknown, onLog: (log: Log) => void): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', 'X-PB-CSRF': readCookie('pb_csrf') },
    body: JSON.stringify(body),
  })
  if (!(res.headers.get('Content-Type') ?? '').includes('application/x-ndjson')) return readJson<T>(res)
  if (!res.body) throw new StreamCut('The engine sent no answer.')
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  const split = lineSplitter()
  let log = emptyLog(Date.now())
  onLog(log)
  for (;;) {
    const { value, done } = await reader.read()
    for (const text of split(value ?? '', done)) {
      const line = parseLine(text)
      if (!line) continue
      if (line.type === 'result') {
        void reader.cancel()
        return line.body as T
      }
      if (line.type === 'error') throw refusal(line)
      log = applyLine(log, line, Date.now())
      onLog(log)
    }
    if (done) throw new StreamCut('The engine stopped before it answered.')
  }
}
