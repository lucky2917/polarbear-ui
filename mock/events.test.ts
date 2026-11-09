import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { createEventsReplay } from './events.ts'

const ROUTE = 'GET /v0/agent/events'
const query = (session: string, after?: string) => new URLSearchParams(after === undefined ? { session } : { session, after })

describe('the mock events route', () => {
  test("replays the sample one line per tick from each sign-in's first read, after a byte cursor", () => {
    let now = Date.parse('2026-11-02T03:33:00Z')
    const route = createEventsReplay(() => now)
    const first = route(ROUTE, query('2026-10-30'), 'a', true)!
    expect(first.status).toBe(200)
    const page = first.body as { items: { id: string }[]; next: string }
    expect(page.items.map((e) => e.id)).toEqual(['1a198965ce8-1'])
    now += 60 * 4
    const second = route(ROUTE, query('2026-10-30', page.next), 'a', true)!.body as typeof page
    expect(second.items).toHaveLength(4)
    expect(Number(second.next)).toBeGreaterThan(Number(page.next))
    expect((route(ROUTE, query('2026-10-30'), 'b', true)!.body as typeof page).items).toHaveLength(1)
    now += 60 * 1000
    const rest = route(ROUTE, query('2026-10-30', second.next), 'a', true)!.body as typeof page
    expect(rest.items).toHaveLength(231 - 5)
    expect(route(ROUTE, query('2026-10-30', rest.next), 'a', true)!.body).toEqual({ items: [], next: rest.next })
  })

  test("serves today's session too, and no file for any other", () => {
    const route = createEventsReplay(() => Date.parse('2026-11-02T03:33:00Z'))
    expect((route(ROUTE, query('2026-11-02'), 'a', true)!.body as { items: unknown[] }).items).toHaveLength(1)
    expect(route(ROUTE, query('2026-11-01', '77'), 'a', true)).toEqual({ status: 200, body: { items: [], next: '0' } })
  })

  test("serves the Senior Trader's own stream for 11 Nov and today, opening on its plan, the whole day within about 5 s", () => {
    const total = readFileSync(new URL('./fixtures/senior-events-2026-11-11.ndjson', import.meta.url), 'utf8').trim().split('\n').length
    let now = Date.parse('2026-11-11T03:10:00Z')
    const route = createEventsReplay(() => now)
    const senior = (session: string, after?: string) => new URLSearchParams({ ...Object.fromEntries(query(session, after)), stream: 'senior' })
    const first = route(ROUTE, senior('2026-11-11'), 'a', true)!.body as { items: { id: string; stage: string; parent: null }[]; next: string }
    expect(first.items).toEqual([expect.objectContaining({ stage: 'plan', parent: null, agent: 'senior' })])
    expect((route(ROUTE, query('2026-11-11'), 'a', true)!.body as typeof first).items[0].id, 'the agents keep their own stream').toBe('1a198965ce8-1')
    now += 2_500
    const half = route(ROUTE, senior('2026-11-11', first.next), 'a', true)!.body as typeof first
    expect(half.items.length).toBeGreaterThan(0)
    expect(half.items.length).toBeLessThan(total - 1)
    now += 2_600
    expect((route(ROUTE, senior('2026-11-11', half.next), 'a', true)!.body as typeof first).items).toHaveLength(total - 1 - half.items.length)
    expect((route(ROUTE, senior('2026-11-10'), 'a', true)!.body as typeof first).items).toHaveLength(0)
    expect(route(ROUTE, new URLSearchParams({ session: '2026-11-11', stream: '../x' }), 'a', true)).toMatchObject({ status: 400, body: { code: 'bad_request' } })
    expect(route(ROUTE, senior('2026-11-11'), 'b', false)?.status).toBe(403)
  })

  test('refuses a bad session or cursor and anyone but the owner', () => {
    const route = createEventsReplay()
    expect(route(ROUTE, query('2026-02-30'), 'a', true)?.status).toBe(400)
    expect(route(ROUTE, query('2026-10-30', '-1'), 'a', true)?.status).toBe(400)
    expect(route(ROUTE, query('2026-10-30'), 'a', false)?.status).toBe(403)
    expect(route('GET /v0/agent/days', query('2026-10-30'), 'a', true)).toBeUndefined()
  })
})
