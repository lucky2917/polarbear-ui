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

  test('refuses a bad session or cursor and anyone but the owner', () => {
    const route = createEventsReplay()
    expect(route(ROUTE, query('2026-02-30'), 'a', true)?.status).toBe(400)
    expect(route(ROUTE, query('2026-10-30', '-1'), 'a', true)?.status).toBe(400)
    expect(route(ROUTE, query('2026-10-30'), 'a', false)?.status).toBe(403)
    expect(route('GET /v0/agent/days', query('2026-10-30'), 'a', true)).toBeUndefined()
  })
})
