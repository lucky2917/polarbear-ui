import { readFileSync } from 'node:fs'
import type { ApiErrorBody } from '../src/data/contract.ts'
import { AGENTS_LOCKED } from './agent.ts'
import { isSession } from './models.ts'

// A real replay of Friday 30 Oct 2026 through core's agents (8 agents, 231 lines; the orders were refused only because it
// ran at night), and the Senior Trader's day on Wednesday 11 Nov 2026, made by hand to the event contract until core's
// rehearsal replaces it. The mock serves each for its own session and for today, a few more lines at a time from each
// sign-in's first read, so the tree and the map grow live in development and tests.
const AGENT_LINE_MS = 60
// The Senior Trader writes thousands of lines a day, so its whole day replays in about this long, however long it is.
const SENIOR_REPLAY_MS = 5_000
const PAGE_MAX = 2_000
const CURSOR = /^\d{1,12}$/

/** Each line of a fixture with its byte offsets, as the engine's cursor counts them. */
function readLines(name: string) {
  const file = readFileSync(new URL(`./fixtures/${name}`, import.meta.url))
  const lines: { start: number; end: number; event: unknown }[] = []
  let start = 0
  while (start < file.length) {
    const newline = file.indexOf(0x0a, start)
    const end = newline === -1 ? file.length : newline + 1
    lines.push({ start, end, event: JSON.parse(file.subarray(start, end).toString('utf8')) })
    start = end
  }
  return lines
}

const SENIOR = readLines('senior-events-2026-11-11.ndjson')
const STREAMS = new Map([
  ['agent', { session: '2026-10-30', lines: readLines('agent-events-2026-10-30.ndjson'), lineMs: AGENT_LINE_MS }],
  ['senior', { session: '2026-11-11', lines: SENIOR, lineMs: SENIOR_REPLAY_MS / SENIOR.length }],
])

type Reply = { status: number; body: { items: unknown[]; next: string } | ApiErrorBody }

const istToday = (now: number) => new Date(now + 19_800_000).toISOString().slice(0, 10)

/**
 * `GET /v0/agent/events` as the engine serves it: whole lines after a byte-offset cursor, at most 2,000 a page, and a
 * session with no file is `{ items: [], next: "0" }`. `stream=senior` reads the Senior Trader's lines, and any stream
 * but `agent` and `senior` is refused. Only those who may watch the agents live read them (D-63).
 */
export function createEventsReplay(now: () => number = Date.now) {
  const started = new Map<string, number>()
  return function eventsRoute(route: string, query: URLSearchParams, signIn: string, readable: boolean): Reply | undefined {
    if (route !== 'GET /v0/agent/events') return undefined
    const session = query.get('session') ?? ''
    const after = query.get('after') ?? '0'
    if (!isSession(session)) return { status: 400, body: { code: 'bad_request', message: 'session must be a date like 2026-10-30' } }
    if (!CURSOR.test(after)) return { status: 400, body: { code: 'bad_request', message: 'after must be a cursor the engine sent' } }
    const name = query.get('stream') ?? 'agent'
    const stream = STREAMS.get(name)
    if (!stream) return { status: 400, body: { code: 'bad_request', message: 'stream must be agent or senior' } }
    if (!readable) return { status: 403, body: AGENTS_LOCKED }
    if (session !== stream.session && session !== istToday(now())) return { status: 200, body: { items: [], next: '0' } }
    const key = `${signIn}|${name}|${session}`
    const since = started.get(key) ?? now()
    started.set(key, since)
    const written = Math.min(stream.lines.length, 1 + Math.floor((now() - since) / stream.lineMs))
    const from = Number(after)
    const page = stream.lines.slice(0, written).filter((line) => line.start >= from).slice(0, PAGE_MAX)
    return { status: 200, body: { items: page.map((line) => line.event), next: String(page.at(-1)?.end ?? from) } }
  }
}
