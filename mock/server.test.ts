import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { parseAlerts, parseAnalysis, parseEdgeDay, parseTrackRecord } from '../src/data/models.ts'
import { createMockServer } from './server.ts'

const server = createMockServer()
let base = ''

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve))
  base = `http://localhost:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

async function signIn(): Promise<{ cookie: string; csrf: string }> {
  const res = await fetch(`${base}/v0/auth/dev`, { redirect: 'manual' })
  const pairs = res.headers.getSetCookie().map((c) => c.split(';')[0])
  const csrf = pairs.find((p) => p.startsWith('pb_csrf='))!.slice('pb_csrf='.length)
  return { cookie: pairs.join('; '), csrf }
}

describe('mock engine auth', () => {
  test('google sign-in is refused as not invited, since the mock allowlist is empty', async () => {
    const res = await fetch(`${base}/v0/auth/google/start`, { redirect: 'manual' })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/signin?error=not_invited')
  })

  test('demo sign-in sets an httpOnly session and a readable csrf cookie, then goes home', async () => {
    const res = await fetch(`${base}/v0/auth/dev`, { redirect: 'manual' })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/')
    const [session, csrf] = res.headers.getSetCookie()
    expect(session).toMatch(/^pb_session=\w+; Path=\/; HttpOnly; SameSite=Lax$/)
    expect(csrf).toMatch(/^pb_csrf=\w+; Path=\/; SameSite=Lax$/)
  })

  test('/v0/me without a session is 401 with an error body', async () => {
    const res = await fetch(`${base}/v0/me`)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ code: 'unauthenticated', message: 'Sign in required.' })
  })

  test('/v0/me with a session returns the user', async () => {
    const { cookie } = await signIn()
    const res = await fetch(`${base}/v0/me`, { headers: { cookie } })
    expect(await res.json()).toEqual({ id: 'demo', email: 'demo@polarbear.local', name: 'Demo User', engineVersion: 'mock' })
  })

  test('sign-out without the matching csrf header is refused', async () => {
    const { cookie } = await signIn()
    const res = await fetch(`${base}/v0/auth/session`, { method: 'DELETE', headers: { cookie, 'X-PB-CSRF': 'wrong' } })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'csrf' })
  })

  test('sign-out with the csrf header ends the session', async () => {
    const { cookie, csrf } = await signIn()
    const res = await fetch(`${base}/v0/auth/session`, { method: 'DELETE', headers: { cookie, 'X-PB-CSRF': csrf } })
    expect(res.status).toBe(204)
    expect((await fetch(`${base}/v0/me`, { headers: { cookie } })).status).toBe(401)
  })

  test('unknown paths are 404 not_found', async () => {
    const res = await fetch(`${base}/v0/nope`)
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ code: 'not_found' })
  })
})

describe('mock engine model outputs', () => {
  async function get(path: string) {
    const { cookie } = await signIn()
    const res = await fetch(`${base}${path}`, { headers: { cookie } })
    return { status: res.status, body: await res.json() }
  }

  test('every model route needs a session', async () => {
    for (const path of ['/v0/edge', '/v0/alerts', '/v0/track-record', '/v0/analyse/CIPLA']) {
      expect((await fetch(`${base}${path}`)).status, path).toBe(401)
    }
  })

  test('sessions cover every edge status and pass the parser', async () => {
    const statuses: Record<string, string> = {
      '2026-10-30': 'final',
      '2026-10-29': 'preview',
      '2026-10-28': 'final_unchecked',
      '2026-10-27': 'unreadable',
      '2026-10-26': 'none',
    }
    for (const [session, status] of Object.entries(statuses)) {
      const { body } = await get(`/v0/edge?session=${session}`)
      expect(parseEdgeDay(body)?.status, session).toBe(status)
    }
    expect((await get('/v0/edge')).body.session).toBe('2026-10-30')
    expect((await get('/v0/edge?session=2026-02-30')).status).toBe(400)
  })

  test('alerts, the track record and analyses pass the parsers and are marked mock', async () => {
    const alerts = parseAlerts((await get('/v0/alerts?session=2026-10-23')).body)!
    expect(new Set(alerts.map((a) => a.kind))).toEqual(new Set(['filing', 'risk']))
    expect(alerts.every((a) => a.mock && a.text.startsWith('Mock'))).toBe(true)
    expect(parseTrackRecord((await get('/v0/track-record')).body)?.mock).toBe(true)
    for (const symbol of ['CIPLA', 'HDFCBANK', 'SBIN']) {
      const analysis = parseAnalysis((await get(`/v0/analyse/${symbol}`)).body)
      expect(analysis?.mock, symbol).toBe(true)
      expect(analysis?.reasons?.every((r) => r.text.startsWith('Mock')) ?? true, symbol).toBe(true)
    }
  })

  test('analyse failures carry their codes', async () => {
    const codes: Record<string, [number, string]> = {
      TCS: [503, 'core_busy'],
      INFY: [504, 'core_timeout'],
      WIPRO: [503, 'core_unavailable'],
      NOTASTOCK: [404, 'unknown_symbol'],
    }
    for (const [symbol, [status, code]] of Object.entries(codes)) {
      const reply = await get(`/v0/analyse/${symbol}`)
      expect([reply.status, reply.body.code], symbol).toEqual([status, code])
    }
  })
})
