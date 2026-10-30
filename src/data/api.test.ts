import { afterEach, describe, expect, test, vi } from 'vitest'
import { ApiError, request } from './api.ts'

function stubFetch(response: Response) {
  const fetch = vi.fn(async () => response)
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('document', { cookie: 'theme=x; pb_csrf=t0k%3D' })
  return fetch
}

function sentHeaders(fetch: ReturnType<typeof stubFetch>): Record<string, string> {
  const init = (fetch.mock.calls[0] as unknown[])[1] as RequestInit
  return init.headers as Record<string, string>
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  test('returns the parsed body on success', async () => {
    stubFetch(Response.json({ name: 'Demo User' }))
    await expect(request('GET', '/v0/me')).resolves.toEqual({ name: 'Demo User' })
  })

  test('sends the csrf cookie value on mutating requests', async () => {
    const fetch = stubFetch(new Response(null, { status: 204 }))
    await request('DELETE', '/v0/auth/session')
    expect(sentHeaders(fetch)['X-PB-CSRF']).toBe('t0k=')
  })

  test('sends no csrf header on reads', async () => {
    const fetch = stubFetch(Response.json({}))
    await request('GET', '/v0/me')
    expect(sentHeaders(fetch)).not.toHaveProperty('X-PB-CSRF')
  })

  test('resolves undefined for 204 No Content', async () => {
    stubFetch(new Response(null, { status: 204 }))
    await expect(request('DELETE', '/v0/auth/session')).resolves.toBeUndefined()
  })

  test('throws ApiError with the engine code and message', async () => {
    stubFetch(Response.json({ code: 'csrf', message: 'Missing CSRF header.' }, { status: 403 }))
    const error = await request('DELETE', '/v0/auth/session').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 403, code: 'csrf', message: 'Missing CSRF header.' })
  })

  test('throws ApiError with code unknown when the error body is not JSON', async () => {
    stubFetch(new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' }))
    const error = await request('GET', '/v0/me').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 502, code: 'unknown', message: 'Bad Gateway' })
  })
})
