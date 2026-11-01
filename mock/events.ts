import { readFileSync } from 'node:fs'
import type { ApiErrorBody } from '../src/data/contract.ts'
import { isSession } from './models.ts'

// A real replay of Friday 30 Oct 2026 through core's agents (8 agents, 231 lines; the orders were refused only because it
// ran at night). The mock serves it for that session and for today, one more line every LINE_MS from each sign-in's
// first read, so the tree grows live in development and tests.
const FILE = readFileSync(new URL('./fixtures/agent-events-2026-10-30.ndjson', import.meta.url))
const REPLAYED = '2026-10-30'
const LINE_MS = 60
const PAGE_MAX = 2_000
const CURSOR = /^\d{1,12}$/

/** Each line with its byte offsets, as the engine's cursor counts them. */
const LINES = (() => {
  const lines: { start: number; end: number; event: unknown }[] = []
  let start = 0
  while (start < FILE.length) {
    const newline = FILE.indexOf(0x0a, start)
    const end = newline === -1 ? FILE.length : newline + 1
    lines.push({ start, end, event: JSON.parse(FILE.subarray(start, end).toString('utf8')) })
    start = end
  }
  return lines
})()

type Reply = { status: number; body: { items: unknown[]; next: string } | ApiErrorBody }

const istToday = (now: number) => new Date(now + 19_800_000).toISOString().slice(0, 10)

/**
 * `GET /v0/agent/events` as the engine serves it: whole lines after a byte-offset cursor, at most 2,000 a page, and a
 * session with no file is `{ items: [], next: "0" }`. Only the owner reads them, or anyone when the agents are public.
 */
export function createEventsReplay(now: () => number = Date.now) {
  const started = new Map<string, number>()
  return function eventsRoute(route: string, query: URLSearchParams, signIn: string, readable: boolean): Reply | undefined {
    if (route !== 'GET /v0/agent/events') return undefined
    const session = query.get('session') ?? ''
    const after = query.get('after') ?? '0'
    if (!isSession(session)) return { status: 400, body: { code: 'bad_request', message: 'session must be a date like 2026-10-30' } }
    if (!CURSOR.test(after)) return { status: 400, body: { code: 'bad_request', message: 'after must be a cursor the engine sent' } }
    if (!readable) return { status: 403, body: { code: 'forbidden', message: "Only the owner can watch the agents' thinking." } }
    if (session !== REPLAYED && session !== istToday(now())) return { status: 200, body: { items: [], next: '0' } }
    const key = `${signIn}|${session}`
    const since = started.get(key) ?? now()
    started.set(key, since)
    const written = Math.min(LINES.length, 1 + Math.floor((now() - since) / LINE_MS))
    const from = Number(after)
    const page = LINES.slice(0, written).filter((line) => line.start >= from).slice(0, PAGE_MAX)
    return { status: 200, body: { items: page.map((line) => line.event), next: String(page.at(-1)?.end ?? from) } }
  }
}
