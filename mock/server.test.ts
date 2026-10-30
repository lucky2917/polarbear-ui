import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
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
  const res = await fetch(`${base}/v0/mock/signin`, { redirect: 'manual' })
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
    const res = await fetch(`${base}/v0/mock/signin`, { redirect: 'manual' })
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
    expect(await res.json()).toEqual({ name: 'Demo User' })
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
