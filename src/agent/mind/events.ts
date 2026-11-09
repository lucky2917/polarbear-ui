// Platform contract section 11: core writes every real step of the agents' session as one line, and a later line with
// the same id updates the step. The engine serves the lines as written; merging them per id is the client's job.

import { request } from '../../data/api.ts'

export const STATES = ['running', 'done', 'failed', 'skipped'] as const
export type MindState = (typeof STATES)[number]

export type MindData = Record<string, unknown>

/** One line as core wrote it: an opening line places the step in the tree, a later one says only what changed. */
export type MindLine = {
  t: number
  id: string
  parent?: string | null
  agent?: string | null
  stage?: string
  state?: MindState
  label?: string
  detail?: string
  data?: MindData
}

/** A step with its lines merged: `t0` when it opened, `t` when it last changed. */
export type MindNode = {
  id: string
  t0: number
  t: number
  parent: string | null
  agent: string | null
  stage?: string
  state: MindState
  label?: string
  detail?: string
  data: MindData
}

export type MindNodes = ReadonlyMap<string, MindNode>

/** The engine's most lines a page; a full page means more are already waiting. */
export const PAGE_MAX = 2_000

const isFields = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const optionalText = (v: unknown) => v === undefined || isText(v)
const optionalRef = (v: unknown) => v === undefined || v === null || isText(v)

/** A line from the engine, or null when it does not have the contract's shape. */
export function parseLine(v: unknown): MindLine | null {
  if (!isFields(v) || !isText(v.id) || v.id === '' || typeof v.t !== 'number' || !Number.isFinite(v.t)) return null
  if (!optionalRef(v.parent) || !optionalRef(v.agent) || !optionalText(v.stage) || !optionalText(v.label) || !optionalText(v.detail)) return null
  if (v.state !== undefined && !STATES.includes(v.state as MindState)) return null
  if (v.data !== undefined && !isFields(v.data)) return null
  return v as MindLine
}

/**
 * The steps with `lines` applied in order, as a new map. A line older than its step's last change is ignored, so a
 * line seen twice never takes a step back; data merges key by key, so a closing line keeps what the opening one said.
 */
export function mergeLines(nodes: MindNodes, lines: readonly MindLine[]): MindNodes {
  const next = new Map(nodes)
  for (const line of lines) {
    const before = next.get(line.id)
    if (before === undefined) {
      next.set(line.id, {
        id: line.id,
        t0: line.t,
        t: line.t,
        parent: line.parent ?? null,
        agent: line.agent ?? null,
        stage: line.stage,
        state: line.state ?? 'running',
        label: line.label,
        detail: line.detail,
        data: line.data ?? {},
      })
      continue
    }
    if (line.t < before.t) continue
    next.set(line.id, {
      ...before,
      t: line.t,
      parent: before.parent ?? line.parent ?? null,
      agent: before.agent ?? line.agent ?? null,
      stage: before.stage ?? line.stage,
      label: before.label ?? line.label,
      state: line.state ?? before.state,
      detail: line.detail ?? before.detail,
      data: line.data === undefined ? before.data : { ...before.data, ...line.data },
    })
  }
  return next
}

export type MindPage = { lines: MindLine[]; next: string }

async function fetchPage(session: string, after: string, stream?: string): Promise<MindPage & { full: boolean }> {
  const query = new URLSearchParams({ session, after, ...(stream && { stream }) })
  const body = await request<unknown>('GET', `/v0/agent/events?${query}`)
  if (!isFields(body) || !Array.isArray(body.items) || !isText(body.next)) throw new Error('The agents’ steps could not be read.')
  const lines = body.items.map(parseLine).filter((line): line is MindLine => line !== null)
  return { lines, next: body.next, full: body.items.length >= PAGE_MAX }
}

/**
 * Every line written after the cursor, asking again at once while the engine sends full pages. Without a `stream` the
 * lines are the agents'; `senior` reads the Senior Trader's own.
 */
export async function fetchLines(session: string, after: string, stream?: 'senior'): Promise<MindPage> {
  const lines: MindLine[] = []
  let cursor = after
  for (;;) {
    const page = await fetchPage(session, cursor, stream)
    lines.push(...page.lines)
    const moved = page.next !== cursor
    cursor = page.next
    if (!page.full || !moved) return { lines, next: cursor }
  }
}
