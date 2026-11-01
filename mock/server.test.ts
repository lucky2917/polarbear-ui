import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { parseAlerts, parseAnalysis, parseEdgeDay, parseTrackRecord } from '../src/data/models.ts'
import WebSocket from 'ws'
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

async function post(path: string, body: unknown) {
  const { cookie, csrf } = await signIn()
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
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

describe('mock engine trading surface', () => {
  test('needs a session and serves the demo account', async () => {
    expect((await fetch(`${base}/v0/accounts`)).status).toBe(401)
    const { cookie } = await signIn()
    const page = await (await fetch(`${base}/v0/accounts`, { headers: { cookie } })).json()
    expect(page.items[0].id).toBe('demo-account')
  })

  test('looks up a list of symbols and previews an order by its quantity', async () => {
    const { cookie, csrf } = await signIn()
    const symbols = await (await fetch(`${base}/v0/symbols?list=INFY,TCS`, { headers: { cookie } })).json()
    expect(symbols.items.map((i: { symbol: string }) => i.symbol)).toEqual(['INFY', 'TCS'])
    const preview = await fetch(`${base}/v0/orders/preview`, {
      method: 'POST',
      headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' },
      body: JSON.stringify({ qty: 3 }),
    })
    expect((await preview.json()).value).toBe(300_000)
  })

  test('the stream answers pings and snapshots for a signed-in session only', async () => {
    const url = base.replace('http', 'ws') + '/v0/stream'
    const refused = new WebSocket(url)
    await new Promise((resolve) => refused.on('error', resolve))
    const { cookie } = await signIn()
    const ws = new WebSocket(url, { headers: { cookie } })
    await new Promise((resolve) => ws.on('open', resolve))
    const replies: { type: string; items?: { type: string }[] }[] = []
    const two = new Promise((resolve) => ws.on('message', (data) => replies.push(JSON.parse(String(data))) === 2 && resolve(undefined)))
    ws.send(JSON.stringify({ op: 'ping', t: 1 }))
    ws.send(JSON.stringify({ op: 'snapshot', topics: ['accounts', 'session'] }))
    await two
    ws.close()
    expect(replies[0].type).toBe('pong')
    expect(replies[1].items?.map((i) => i.type)).toEqual(['account', 'session'])
  })
})

describe('mock engine strategies', () => {
  const rule = { name: 'dip in an uptrend', entry: 'close > sma(close, 200) and rsi(2) < 10' }

  test('every route needs a session', async () => {
    for (const path of ['/v0/strategies/check', '/v0/strategies/backtest', '/v0/strategies/draft']) {
      expect((await fetch(`${base}${path}`, { method: 'POST', body: JSON.stringify({ rule }) })).status, path).toBe(401)
    }
  })

  test("serve core's real check and report", async () => {
    const check = await post('/v0/strategies/check', { rule })
    expect(check.status).toBe(200)
    expect(check.body.plain).toMatch(/^Among the 200 most traded NSE stocks/)
    const report = await post('/v0/strategies/backtest', { rule })
    expect(report.status).toBe(200)
    expect(report.body.verdict).toBe('Does not work: it loses money after charges.')
    expect(report.body.recentTrades).toHaveLength(200)
  })

  test('refuse a rule naming future as core does, and a body without a rule', async () => {
    for (const path of ['/v0/strategies/check', '/v0/strategies/backtest']) {
      const refused = await post(path, { rule: { ...rule, entry: 'close > future(close, 1)' } })
      expect([refused.status, refused.body.code], path).toEqual([422, 'rule_invalid'])
      expect(refused.body.message).toMatch(/^'future' is not in the function library: sma, ema/)
      expect((await post(path, {})).body.code, path).toBe('bad_request')
    }
  })

  test("serve core's real strategy library to a signed-in user", async () => {
    expect((await fetch(`${base}/v0/strategies/library`)).status).toBe(401)
    const { cookie } = await signIn()
    const res = await fetch(`${base}/v0/strategies/library`, { headers: { cookie } })
    expect(res.status).toBe(200)
    const library = await res.json()
    expect([library.tried, library.discovered, library.survivors]).toEqual([47, 16, 12])
    expect(library.setups).toHaveLength(47)
    expect(library.setups[0].rule).toMatchObject({ name: 'Overbought short', entry: 'ret(5) > 6 and rsi(2) > 95', since: '2016-06-01' })
  })

  test("draft an idea as the example rule's check, and refuse one that needs tomorrow's price", async () => {
    const drafted = await post('/v0/strategies/draft', { idea: 'buy dips in stocks above their 200-day average' })
    expect(drafted.status).toBe(200)
    expect(drafted.body.rule.entry).toBe('close > sma(close, 200) and rsi(2) < 10')
    expect(drafted.body.plain).toMatch(/^Among the 200 most traded NSE stocks/)
    const refused = await post('/v0/strategies/draft', { idea: 'buy what rises Tomorrow' })
    expect([refused.status, refused.body]).toEqual([422, { code: 'rule_invalid', message: "it needs tomorrow's price" }])
    for (const idea of ['', ' ', 'x'.repeat(1001), 7]) expect((await post('/v0/strategies/draft', { idea })).body.code).toBe('bad_request')
  })
})

describe('mock engine research desk', () => {
  test('needs a session', async () => {
    expect((await fetch(`${base}/v0/ask`, { method: 'POST', body: JSON.stringify({ question: 'How did RELIANCE do?' }) })).status).toBe(401)
  })

  test("answer with core's real RELIANCE history, one source and one chart", async () => {
    const { status, body } = await post('/v0/ask', { question: 'How did RELIANCE do this year?' })
    expect(status).toBe(200)
    expect(body.answer).toMatch(/^RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30/)
    expect(body.declined).toBeUndefined()
    expect(body.sources).toEqual([{ tool: 'symbol_history', source: 'NSE bhavcopy (official end of day)', from: '2026-01-01', to: '2026-10-30' }])
    expect(body.charts).toHaveLength(1)
    expect(body.charts[0].title).toBe('RELIANCE close, Rs')
    expect(body.charts[0].points.at(-1)).toEqual({ day: '2026-10-30', value: 1164.9 })
    expect(body.dataThrough).toBe('2026-10-30')
  })

  test('decline a question asking to predict, keeping its sources', async () => {
    const { status, body } = await post('/v0/ask', { question: 'Predict RELIANCE for next week' })
    expect(status).toBe(200)
    expect(body.answer).toBeUndefined()
    expect(body.declined).toMatch(/^I could not verify every figure/)
    expect(body.sources).toHaveLength(1)
    expect(body.charts).toEqual([])
  })

  test("answer a question naming TCS, INFY or WIPRO with their analysis's core error", async () => {
    for (const [question, status, code] of [
      ['How did tcs do?', 503, 'core_busy'],
      ['Compare INFY and RELIANCE', 504, 'core_timeout'],
      ['WIPRO in 2026', 503, 'core_unavailable'],
    ] as const) {
      const reply = await post('/v0/ask', { question })
      expect([reply.status, reply.body.code], question).toEqual([status, code])
    }
  })

  test('refuse a question that is empty or too long', async () => {
    for (const question of ['', '   ', 'x'.repeat(1001), undefined]) expect((await post('/v0/ask', { question })).body.code).toBe('bad_request')
  })
})

describe('mock engine agent journal', () => {
  async function get(path: string) {
    const { cookie } = await signIn()
    const res = await fetch(`${base}${path}`, { headers: { cookie } })
    return { status: res.status, body: await res.json() }
  }

  test('every route needs a session', async () => {
    for (const path of ['/v0/agent/days', '/v0/agent/days/2026-10-30']) expect((await fetch(`${base}${path}`)).status, path).toBe(401)
  })

  test('lists the traded day and the skipped day, newest first, like the engine', async () => {
    const { status, body } = await get('/v0/agent/days')
    expect(status).toBe(200)
    expect(body).toEqual({
      items: [
        { session: '2026-10-30', orders: 24, dayPnl: -138_341 },
        { session: '2026-10-29', skipped: 'the morning edge file was not ready before 09:14', orders: 0 },
      ],
      next: null,
    })
  })

  test('serves each day as core wrote it, and refuses a bad or missing session like the engine', async () => {
    const traded = await get('/v0/agent/days/2026-10-30')
    expect(traded.status).toBe(200)
    expect(traded.body.orders).toHaveLength(24)
    expect(traded.body.close).toEqual({ equity: 99_861_659, dayPnl: -138_341, chargesToday: 92_155 })
    expect(traded.body.brainNote).toMatch(/^World markets were mixed overnight/)
    expect((await get('/v0/agent/days/2026-10-29')).body).toEqual({
      session: '2026-10-29',
      account: 'Morning Edge agent',
      skipped: 'the morning edge file was not ready before 09:14',
    })
    expect([(await get('/v0/agent/days/2026-02-30')).body.code, (await get('/v0/agent/days/2026-10-28')).body.code]).toEqual([
      'bad_request',
      'not_found',
    ])
  })
})
