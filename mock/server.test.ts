import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { AgentAccount, AgentConfig, TradeReport } from '../src/data/contract.ts'
import { parseAlerts, parseAnalysis, parseEdgeDay, parseEdgeHistory, parseEdgeHistoryYear, parseEdgeLive, parseTrackRecord } from '../src/data/models.ts'
import WebSocket from 'ws'
import { createMockServer } from './server.ts'
import { lockProParts } from './trades.ts'

const server = createMockServer()
let base = ''

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve))
  base = `http://localhost:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

async function signIn(query = ''): Promise<{ cookie: string; csrf: string }> {
  const res = await fetch(`${base}/v0/auth/dev${query}`, { redirect: 'manual' })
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

  test('a guest sign-in is someone who does not own the platform', async () => {
    const { cookie } = await signIn('?user=guest')
    const res = await fetch(`${base}/v0/me`, { headers: { cookie } })
    expect(await res.json()).toMatchObject({ id: 'guest', name: 'Guest User' })
  })

  test('each guest sign-in is a new guest, as the engine does with PB_DEV_GUESTS', async () => {
    const me = async (cookie: string) => (await fetch(`${base}/v0/me`, { headers: { cookie } })).json()
    const [first, second] = await Promise.all([signIn('?guest=1'), signIn('?guest=1')])
    const [a, b] = [await me(first.cookie), await me(second.cookie)]
    expect(a).toMatchObject({ name: 'Guest', email: expect.stringMatching(/^guest-\w+@guest\.polarbear$/) })
    expect(a.id).not.toBe(b.id)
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

describe('mock engine disclaimer', () => {
  async function accept(session: { cookie: string; csrf: string }, version: unknown) {
    const res = await fetch(`${base}/v0/disclaimer/accept`, {
      method: 'POST',
      headers: { cookie: session.cookie, 'x-pb-csrf': session.csrf, 'content-type': 'application/json' },
      body: JSON.stringify({ version }),
    })
    return { status: res.status, body: await res.json() }
  }

  const read = async ({ cookie }: { cookie: string }) => (await fetch(`${base}/v0/disclaimer`, { headers: { cookie } })).json()

  test('needs a session', async () => {
    expect((await fetch(`${base}/v0/disclaimer`)).status).toBe(401)
    expect((await fetch(`${base}/v0/disclaimer/accept`, { method: 'POST', body: '{"version":"2026-11-01"}' })).status).toBe(401)
  })

  test("serves the engine's wording, not yet accepted by a fresh sign-in", async () => {
    const body = await read(await signIn())
    expect(body).toMatchObject({ version: '2026-11-01', title: 'Before you continue', acceptedToday: false })
    expect(body.points).toHaveLength(5)
    expect(body.accept).toBe('Click I accept only if you agree to these conditions.')
    expect(body.footer).toBe('AI predictions, not advice. Paper trading only. Investments in the securities market are subject to market risks.')
  })

  test('accepting the current wording counts for that sign-in only, and accepting again is fine', async () => {
    const session = await signIn()
    expect(await accept(session, '2026-11-01')).toEqual({ status: 200, body: { acceptedToday: true } })
    expect(await accept(session, '2026-11-01')).toEqual({ status: 200, body: { acceptedToday: true } })
    expect((await read(session)).acceptedToday).toBe(true)
    expect((await read(await signIn())).acceptedToday).toBe(false)
  })

  test('refuses wording that is not the current one with 409, like the engine', async () => {
    const session = await signIn()
    for (const version of ['2026-10-31', undefined]) {
      expect(await accept(session, version)).toEqual({ status: 409, body: { code: 'conflict', message: 'the disclaimer changed; read it again' } })
    }
    expect((await read(session)).acceptedToday).toBe(false)
  })
})

describe('mock engine model outputs', () => {
  async function get(path: string) {
    const { cookie } = await signIn()
    const res = await fetch(`${base}${path}`, { headers: { cookie } })
    return { status: res.status, body: await res.json() }
  }

  test('every model route needs a session', async () => {
    for (const path of ['/v0/edge', '/v0/edge/live', '/v0/alerts', '/v0/track-record', '/v0/analyse/CIPLA']) {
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

  test('a free plan gets the top 5 of each list and counts for the rest; the Pro owner gets all', async () => {
    const { cookie } = await signIn('?user=guest')
    const free = parseEdgeDay(await (await fetch(`${base}/v0/edge?session=2026-10-30`, { headers: { cookie } })).json())!
    expect([free.call?.buy.length, free.call?.sell.length, free.call?.lockedBuy, free.call?.lockedSell]).toEqual([5, 5, 20, 20])
    const pro = parseEdgeDay((await get('/v0/edge?session=2026-10-30')).body)!
    expect([pro.call?.buy.length, pro.call?.sell.length, pro.call?.lockedBuy, pro.call?.lockedSell]).toEqual([25, 25, undefined, undefined])
  })

  test('the live score passes the parser, moves on every request, waits on the preview session and is 404 without lists', async () => {
    const first = parseEdgeLive((await get('/v0/edge/live?session=2026-10-30')).body)!
    const second = parseEdgeLive((await get('/v0/edge/live?session=2026-10-30')).body)!
    expect([first.picks, first.priced, first.universe, first.byPick.length]).toEqual([50, 48, 500, 50])
    expect(first.byPick.filter((p) => p.move === null).map((p) => p.ltp)).toEqual([null, null])
    expect(second.netBps).not.toBe(first.netBps)
    expect(parseEdgeLive((await get('/v0/edge/live?session=2026-10-29')).body)?.waiting).toMatch(/^Mock: /)
    expect((await get('/v0/edge/live?session=2026-10-26')).status).toBe(404)
    expect((await get('/v0/edge/live?session=2026-02-30')).status).toBe(400)
  })

  test('the live score is Pro\'s: a free plan gets plan_required and no figures', async () => {
    const { cookie } = await signIn('?user=guest')
    const res = await fetch(`${base}/v0/edge/live?session=2026-10-30`, { headers: { cookie } })
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ code: 'plan_required', message: 'The live score is part of Pro.', feature: 'fullPredictions' })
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

  test('the edge history index is public, a year needs a session, and both pass the parsers', async () => {
    const index = parseEdgeHistory(await (await fetch(`${base}/v0/public/edge-history`)).json())!
    expect(index.method.every((line) => line.startsWith('Mock'))).toBe(true)
    expect([index.backtest.sessions, index.live.sessions]).toEqual([4, 2])
    for (const { year, backtest, live } of index.years) {
      const page = parseEdgeHistoryYear((await get(`/v0/edge/history/${year}`)).body)!
      expect([page.backtest, page.live], `${year}`).toEqual([backtest, live])
      expect(page.days.every((d) => d.session.startsWith(`${year}`) && d.report.every((line) => line.startsWith('Mock'))), `${year}`).toBe(true)
    }
    expect(index.years.find((y) => y.year === 2025)?.backtest.t).toBeUndefined()
    expect((await fetch(`${base}/v0/edge/history/2025`)).status).toBe(401)
    expect((await get('/v0/edge/history/20x5')).status).toBe(400)
    expect((await get('/v0/edge/history/2019')).status).toBe(404)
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

  test('answer a news question with the article it cites, linked in the answer and its sources', async () => {
    const { status, body } = await post('/v0/ask', { question: 'What is the news on Reliance?' })
    expect(status).toBe(200)
    expect(body.answer).toContain('https://www.livemint.com/companies/news/reliance-q2-results')
    expect(body.sources).toContainEqual(expect.objectContaining({ tool: 'article', url: 'https://www.livemint.com/companies/news/reliance-q2-results' }))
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

  async function put(items: unknown) {
    const { cookie, csrf } = await signIn()
    const res = await fetch(`${base}/v0/agent/agents`, {
      method: 'PUT',
      headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' },
      body: JSON.stringify({ items }),
    })
    return { status: res.status, body: await res.json() }
  }

  test('every route needs a session', async () => {
    for (const path of ['/v0/agent/agents', '/v0/agent/accounts', '/v0/agent/days', '/v0/agent/days/2026-10-30']) expect((await fetch(`${base}${path}`)).status, path).toBe(401)
  })

  test("serves every agent's account today to the owner, the Senior Trader's slots too, moving on each request, with one agent not traded yet", async () => {
    const first = (await get('/v0/agent/accounts')).body
    const second = (await get('/v0/agent/accounts')).body
    expect(first.asOfT).toEqual(expect.any(Number))
    const main: AgentAccount = first.items[0]
    expect([main.agentId, main.name, main.ordersPlaced, main.ordersFilled, main.openPositions, main.positions.length]).toEqual(['main', 'Morning Edge agent', 24, 17, 17, 17])
    expect(main.equity).toBe(main.capital + main.dayPnl)
    expect(first.items.find((a: AgentAccount) => a.agentId === 'inr-500000')).toMatchObject({ ordersPlaced: 0, openPositions: 0, dayPnl: 0, chargesToday: 0 })
    expect(first.items.at(-1)).toMatchObject({ agentId: 'st-inr-500000', name: 'Senior Trader ₹5,00,000', ordersPlaced: 47, ordersFilled: 44 })
    expect(second.items[0].dayPnl).not.toBe(main.dayPnl)
  })

  test('the owner, a Pro plan and anyone while the agents are public watch them live; Free sees only the counts', async () => {
    const watch = async (query: string) => {
      const { cookie } = await signIn(query)
      const list = await (await fetch(`${base}/v0/agent/agents`, { headers: { cookie } })).json()
      const statuses = await Promise.all(['/v0/agent/accounts', '/v0/agent/days', '/v0/agent/days/2026-10-30', '/v0/agent/events?session=2026-10-30'].map(async (path) => (await fetch(`${base}${path}`, { headers: { cookie } })).status))
      return [list.editable, list.public, ...new Set(statuses)]
    }
    expect(await watch('?guest=1')).toEqual([false, false, 403])
    expect(await watch('?guest=1&plan=pro')).toEqual([false, true, 200])
    expect(await watch('?guest=1&public=1')).toEqual([false, true, 200])
    expect(await watch('?plan=free')).toEqual([true, true, 200])

    const { cookie } = await signIn('?guest=1')
    const locked = await (await fetch(`${base}/v0/agent/accounts`, { headers: { cookie } })).json()
    expect(locked).toEqual({ code: 'plan_required', message: 'Live AI trading is part of Pro.', feature: 'liveAgents', agents: 16, ordersToday: 388 })
    expect((await fetch(`${base}/v0/agent/days/30-10-2026`, { headers: { cookie } })).status, 'a bad session is refused first').toBe(400)
  })

  test("serves the engine's default agents, main first and the Senior Trader's slots last, named in Indian digit grouping, editable by the demo owner", async () => {
    const { status, body } = await get('/v0/agent/agents')
    expect(status).toBe(200)
    expect(body.editable).toBe(true)
    expect(body.items.map((a: AgentConfig) => [a.id, a.name, a.capital])).toEqual([
      ['main', 'Morning Edge agent', 100_000_000],
      ['inr-10000', 'Agent ₹10,000', 1_000_000],
      ['inr-15000', 'Agent ₹15,000', 1_500_000],
      ['inr-25000', 'Agent ₹25,000', 2_500_000],
      ['inr-50000', 'Agent ₹50,000', 5_000_000],
      ['inr-100000', 'Agent ₹1,00,000', 10_000_000],
      ['inr-250000', 'Agent ₹2,50,000', 25_000_000],
      ['inr-500000', 'Agent ₹5,00,000', 50_000_000],
      ['st-main', 'Senior Trader ₹10 lakh', 100_000_000],
      ['st-inr-10000', 'Senior Trader ₹10,000', 1_000_000],
      ['st-inr-15000', 'Senior Trader ₹15,000', 1_500_000],
      ['st-inr-25000', 'Senior Trader ₹25,000', 2_500_000],
      ['st-inr-50000', 'Senior Trader ₹50,000', 5_000_000],
      ['st-inr-100000', 'Senior Trader ₹1,00,000', 10_000_000],
      ['st-inr-250000', 'Senior Trader ₹2,50,000', 25_000_000],
      ['st-inr-500000', 'Senior Trader ₹5,00,000', 50_000_000],
    ])
  })

  test('a guest gets the list without the edit mark and may not change it', async () => {
    const { cookie, csrf } = await signIn('?user=guest')
    expect((await (await fetch(`${base}/v0/agent/agents`, { headers: { cookie } })).json()).editable).toBe(false)
    const res = await fetch(`${base}/v0/agent/agents`, {
      method: 'PUT',
      headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'forbidden' })
  })

  test('echoes a list that passes the rules, and refuses any rule broken with a plain message', async () => {
    const main = { id: 'main', name: 'Morning Edge agent', capital: 100_000_000 }
    expect(await put([main, { id: 'inr-5000', name: 'Agent ₹5,000', capital: 500_000 }])).toEqual({
      status: 200,
      body: { items: [main, { id: 'inr-5000', name: 'Agent ₹5,000', capital: 500_000 }] },
    })
    const refused = [
      'not a list',
      [main, main],
      [{ ...main, id: '../etc' }],
      [{ ...main, name: '  ' }],
      [{ ...main, capital: 499_999 }],
      [{ ...main, capital: 1_000_000_001 }],
      Array.from({ length: 25 }, (_, i) => ({ ...main, id: `inr-${i}` })),
    ]
    for (const items of refused) expect((await put(items)).body.code, JSON.stringify(items).slice(0, 40)).toBe('bad_request')
  })

  test("serves main's journal with or without its id, an empty one for a new agent, and refuses a bad id", async () => {
    expect((await get('/v0/agent/days?agent=main')).body.items).toHaveLength(2)
    expect(await get('/v0/agent/days?agent=inr-10000')).toEqual({ status: 200, body: { items: [], next: null } })
    expect((await get('/v0/agent/days/2026-10-30?agent=inr-10000')).status).toBe(404)
    expect((await get('/v0/agent/days?agent=..%2Fsecrets')).body.code).toBe('bad_request')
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

describe('mock engine trade check', () => {
  const ZERODHA = 'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time\n'

  test('needs a session', async () => {
    expect((await fetch(`${base}/v0/trades/analyse`, { method: 'POST' })).status).toBe(401)
  })

  test('reports a Zerodha tradebook, or any file with the columns by name', async () => {
    const zerodha = await post('/v0/trades/analyse', { name: 'tradebook.csv', text: ZERODHA })
    expect(zerodha.status).toBe(200)
    expect(zerodha.body).toMatchObject({ broker: 'Zerodha', from: '2026-10-01', to: '2026-10-30', roundTrips: 69, open: 2 })
    expect(zerodha.body.trades).toHaveLength(69)
    const byName = await post('/v0/trades/analyse', { name: 'mine.csv', text: 'Symbol,Side,Quantity,Price,Time\n' })
    expect(byName.body.broker).toBe('Columns by name')
    expect(zerodha.body.locked, 'Pro sees every finding').toBeUndefined()
  })

  test('a free plan sees every finding but Pro\'s and the first 3 costly habits, with a count of the rest, and no what-if or months', async () => {
    const whatIf = [{ id: 'revenge', label: 'Bigger trades opened right after a loss', trades: 3, netPnl: -9000, netPnlWithout: 735880 }]
    const byMonth = [{ month: '2026-10', trades: 1, grossPnl: 2100, charges: 590, netPnl: 1510, winRate: 1 }]
    const findings = ['charges', 'holding', 'payoff', 'revenge', 'busy', 'expiry_day', 'mix'].map((id) => ({ id, tone: id === 'mix' ? 'info' : 'warning', text: id }))
    const cut = lockProParts({ findings, whatIf, byMonth, whatIfNetPnl: -9000 } as TradeReport)
    expect(cut.findings.map((f) => f.id)).toEqual(['charges', 'holding', 'payoff', 'revenge', 'mix'])
    expect(cut.locked).toEqual({ findings: 2 })
    expect([cut.whatIf, cut.byMonth, cut.whatIfNetPnl]).toEqual([[], [], -9000])
  })

  test("an F&O tradebook gets core's F&O report: Pro sees each habit and month, Free their count and total", async () => {
    const text = readFileSync(new URL('./fixtures/tradebook-fno.csv', import.meta.url), 'utf8')
    const pro = (await post('/v0/trades/analyse', { name: 'fno.csv', text })).body as TradeReport
    expect(pro).toMatchObject({ from: '2026-08-03', to: '2026-10-30', roundTrips: 37, whatIfNetPnl: -1_349_050 })
    expect(pro.whatIf.map((w) => w.id)).toEqual(['expiry_day', 'held_to_expiry', 'deep_otm', 'overtrading', 'revenge'])
    expect(pro.byMonth.map((m) => m.month)).toEqual(['2026-08', '2026-09', '2026-10'])
    expect(pro.trades.find((t) => t.expired)).toMatchObject({ segment: 'options', underlying: 'NIFTY', exitPrice: 0 })
    const { cookie, csrf } = await signIn('?plan=free')
    const res = await fetch(`${base}/v0/trades/analyse`, { method: 'POST', headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'fno.csv', text }) })
    const free = (await res.json()) as TradeReport
    expect([free.whatIf, free.byMonth, free.whatIfNetPnl, free.locked]).toEqual([[], [], -1_349_050, { findings: 4 }])
  })

  test("refuses a file missing columns with core's message, one over 2 MB, and a body without a name", async () => {
    expect(await post('/v0/trades/analyse', { name: 'x.csv', text: 'symbol,qty,price\n' })).toEqual({
      status: 422,
      body: { code: 'unreadable_file', message: 'the file needs columns for side, quantity, time; a tradebook needs symbol, side, quantity, price and time' },
    })
    expect((await post('/v0/trades/analyse', { name: 'x.csv', text: 'a'.repeat(2_000_001) })).status).toBe(413)
    expect((await post('/v0/trades/analyse', { name: '', text: ZERODHA })).status).toBe(400)
  })
})

describe('mock engine public routes', () => {
  test('prices a flat ₹50,000 intraday round trip like the engine, without a session', async () => {
    const res = await fetch(`${base}/v0/public/charges?buy=5000000&sell=5000000&qty=1&product=intraday`)
    expect(res.status).toBe(200)
    const quote = await res.json()
    expect(quote.lines.map((l: { id: string }) => l.id)).toEqual(['brokerage', 'stt', 'exchange', 'sebi', 'stamp', 'gst'])
    // Per leg, rounded like the engine: ₹15 brokerage, ₹1.53 exchange, ₹0.05 SEBI, 18% GST on ₹16.58; ₹12.50 STT on the sell, ₹1.50 stamp on the buy.
    expect(quote.lines.map((l: { amount: number }) => l.amount)).toEqual([3000, 1250, 306, 10, 150, 596])
    expect(quote).toMatchObject({ gross: 0, charges: 5312, net: -5312 })
    expect(quote.breakevenPct).toBeCloseTo(0.10624, 5)
  })

  test('refuses prices, quantities and products out of range', async () => {
    for (const query of ['buy=0&sell=1&qty=1&product=intraday', 'buy=1&sell=100000001&qty=1&product=intraday', 'buy=1&sell=1&qty=100001&product=intraday', 'buy=1&sell=1&qty=1&product=futures', 'buy=1.5&sell=1&qty=1&product=intraday']) {
      const res = await fetch(`${base}/v0/public/charges?${query}`)
      expect(res.status, query).toBe(400)
      expect((await res.json()).code).toBe('bad_request')
    }
  })

  test('serves the plans, packs and costs without a session, paid plans closed until payments open', async () => {
    const plans = await (await fetch(`${base}/v0/public/plans`)).json()
    expect(plans.costs).toEqual({
      ask: { min: 9, max: 16 }, askThinking: { min: 11, max: 22 }, draft: { min: 3, max: 3 }, draftThinking: { min: 6, max: 15 },
      backtest: 3, tradeCheck: 10, firstTradeCheckFree: true, firstQuestionDeep: true,
    })
    expect(plans.usage).toEqual({ bonusEvery: 200, bonusCredits: 20, bonusDays: 60, dailyCap: 300 })
    expect(plans.plans.map((p: { id: string; available: boolean }) => [p.id, p.available])).toEqual([['free', true], ['pro_monthly', false]])
    expect(plans.packs).toEqual([
      { id: 'credits_60', name: '60 credits', pricePaise: 9900, credits: 60 },
      { id: 'credits_250', name: '250 credits', pricePaise: 29900, credits: 250 },
      { id: 'credits_600', name: '600 credits', pricePaise: 59900, credits: 600 },
    ])
    expect(plans.plans[0]).toMatchObject({ signupCredits: 30, monthlyCredits: 0, features: [], limits: { watchlists: 1, symbolsPerList: 15 } })
    expect(plans.plans[1]).toMatchObject({ pricePaise: 89900, interval: 'month', monthlyCredits: 1000, features: ['deepThinking', 'fullPredictions', 'liveAlerts', 'liveAgents', 'fullTradeCheck'] })
    expect(plans.plans[1]).not.toHaveProperty('seatsLeft')
  })
})

describe('mock engine billing and profile', () => {
  test('need a session', async () => {
    for (const path of ['/v0/billing', '/v0/billing/history', '/v0/me/profile', '/v0/me/email-prefs']) expect((await fetch(`${base}${path}`)).status, path).toBe(401)
  })

  test('product news is off until it is turned on, and the prefs take exactly { news }', async () => {
    const { cookie, csrf } = await signIn('?user=new')
    const prefs = async () => (await fetch(`${base}/v0/me/email-prefs`, { headers: { cookie } })).json()
    const put = (body: unknown) =>
      fetch(`${base}/v0/me/email-prefs`, { method: 'PUT', headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    expect(await prefs()).toEqual({ news: false })
    const saved = await put({ news: true })
    expect([saved.status, await saved.json()]).toEqual([200, { news: true }])
    expect(await prefs()).toEqual({ news: true })
    for (const bad of [{ news: 'yes' }, { news: true, receipts: false }, {}]) expect((await put(bad)).status, JSON.stringify(bad)).toBe(400)
    expect(await prefs()).toEqual({ news: true })
  })

  test('a fresh free sign-in has its signup credits and nothing else; the demo owner is on Pro', async () => {
    const { cookie } = await signIn('?plan=free')
    const billing = await (await fetch(`${base}/v0/billing`, { headers: { cookie } })).json()
    expect(billing).toMatchObject({ plan: 'free', status: 'none', periodEndT: null, balance: 30, monthlyGrant: 0, paymentsOpen: false, features: [], limits: { watchlists: 1, symbolsPerList: 15 } })
    expect(billing.costs).toMatchObject({ ask: { min: 9, max: 16 }, backtest: 3, tradeCheck: 10, firstTradeCheckFree: true, firstQuestionDeep: true })
    expect([billing.nextGrantAt, billing.runsOutAt], 'no grant to come and no use to forecast from').toEqual([null, null])
    expect(billing.history.items).toEqual([{ t: expect.any(Number), delta: 30, reason: 'signup', detail: 'Signup credits' }])
    const owner = await (await fetch(`${base}/v0/billing`, { headers: { cookie: (await signIn()).cookie } })).json()
    expect(owner).toMatchObject({ plan: 'pro_monthly', balance: 1002, costs: { backtest: 3, tradeCheck: 10 }, limits: { watchlists: 10, symbolsPerList: 50 } })
    expect(owner.nextGrantAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // 28 credits over the last 7 days: the 1,000 Pro credits end with the period first, then the rest last 2 more weeks.
    const days = (Date.parse(owner.runsOutAt) - Date.parse(new Date(Date.now() + 19_800_000).toISOString().slice(0, 10))) / 86_400_000
    expect(days).toBe(20)
    expect(billing.history.next).toBeNull()
  })

  test('the demo owner is on Pro', async () => {
    const { cookie } = await signIn()
    const billing = await (await fetch(`${base}/v0/billing`, { headers: { cookie } })).json()
    expect(billing).toMatchObject({ plan: 'pro_monthly', status: 'active', monthlyGrant: 1000 })
  })

  test('the demo user is onboarded and a new user is not', async () => {
    const demo = await signIn()
    expect(await (await fetch(`${base}/v0/me/profile`, { headers: { cookie: demo.cookie } })).json()).toMatchObject({ onboarded: true })
    const fresh = await signIn('?user=new')
    expect(await (await fetch(`${base}/v0/me/profile`, { headers: { cookie: fresh.cookie } })).json()).toEqual({
      trades: null, experience: null, firstWant: null, onboarded: false,
    })
  })

  test('saves answers from the allowlists and refuses anything else', async () => {
    const { cookie, csrf } = await signIn('?user=new')
    const put = (body: unknown) =>
      fetch(`${base}/v0/me/profile`, { method: 'PUT', headers: { cookie, 'x-pb-csrf': csrf, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const answers = { trades: 'intraday', experience: null, firstWant: 'trade_check', onboarded: true }
    const saved = await put(answers)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual(answers)
    expect(await (await fetch(`${base}/v0/me/profile`, { headers: { cookie } })).json()).toEqual(answers)
    expect((await put({ ...answers, trades: 'futures' })).status).toBe(400)
    expect((await put({ ...answers, extra: 1 })).status).toBe(400)
    expect((await put({ trades: null, experience: null, firstWant: null })).status).toBe(400)
  })
})

async function postAs(session: { cookie: string; csrf: string }, path: string, body: unknown, accept = 'application/json') {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { cookie: session.cookie, 'x-pb-csrf': session.csrf, 'content-type': 'application/json', accept },
    body: JSON.stringify(body),
  })
  return { status: res.status, type: res.headers.get('content-type') ?? '', text: await res.text() }
}

const lines = (text: string) => text.trim().split('\n').map((l) => JSON.parse(l))
const balanceOf = async (cookie: string) => (await (await fetch(`${base}/v0/billing`, { headers: { cookie } })).json()).balance

describe('mock engine live steps (contract section 1)', () => {
  test('a streamed question sends real steps, its running spend and the check, then the result with what it spent', async () => {
    const session = await signIn('?plan=free')
    const res = await postAs(session, '/v0/ask', { question: 'How did RELIANCE do this year?' }, 'application/x-ndjson')
    expect(res.status).toBe(200)
    expect(res.type).toContain('application/x-ndjson')
    const got = lines(res.text)
    expect(got[0]).toEqual({ type: 'step', id: 's1', label: 'Reading your question', state: 'running' })
    expect(got).toContainEqual({ type: 'step', id: 's2', label: 'Looking up daily prices for RELIANCE', state: 'running' })
    expect(got).toContainEqual({ type: 'check', label: 'Checking every figure against NSE data', passed: 4, total: 4 })
    expect(got.filter((l) => l.type === 'usage')).toEqual([{ type: 'usage', spent: 3 }, { type: 'usage', spent: 7 }, { type: 'usage', spent: 10 }])
    expect(got.at(-1)).toMatchObject({ type: 'result', spent: 10 })
    expect(got.at(-1).body.answer).toContain('RELIANCE fell 25.82%')
    expect(await balanceOf(session.cookie)).toBe(20)
  })

  test("core's failure arrives as an error line after the steps, and nothing is spent", async () => {
    const session = await signIn('?plan=free')
    const got = lines((await postAs(session, '/v0/ask', { question: 'How did TCS do?' }, 'application/x-ndjson')).text)
    expect(got).toContainEqual({ type: 'step', id: 's2', state: 'failed' })
    expect(got.at(-1)).toEqual({ type: 'error', status: 503, code: 'core_busy', error: 'Mock: core is analysing other stocks.' })
    expect(await balanceOf(session.cookie)).toBe(30)
  })

  test('a short balance is 402 with the balance and cost, plain or as one error line', async () => {
    const session = await signIn('?plan=free&credits=2')
    const backtest = { rule: { name: 'x', entry: 'close > 1' } }
    const plain = await postAs(session, '/v0/strategies/backtest', backtest)
    expect(plain.status).toBe(402)
    expect(JSON.parse(plain.text)).toEqual({ code: 'payment_required', message: 'You need 3 credits for this; you have 2.', balance: 2, cost: 3 })
    const streamed = await postAs(session, '/v0/strategies/backtest', backtest, 'application/x-ndjson')
    expect(streamed.status).toBe(200)
    expect(lines(streamed.text)).toEqual([{ type: 'error', status: 402, code: 'payment_required', error: 'You need 3 credits for this; you have 2.', balance: 2, cost: 3 }])
    const none = await signIn('?plan=free&credits=0')
    expect((await postAs(none, '/v0/ask', { question: 'q' })).status).toBe(402)
  })

  test("deep thinking on a free plan is the first question's taste, then plan_required; Pro thinks deeply", async () => {
    const free = await signIn('?plan=free')
    expect((await postAs(free, '/v0/ask', { question: 'q', thinking: true })).status, 'the one taste').toBe(200)
    expect((await (await fetch(`${base}/v0/billing`, { headers: { cookie: free.cookie } })).json()).costs.firstQuestionDeep).toBe(false)
    const refused = await postAs(free, '/v0/ask', { question: 'q', thinking: true })
    expect(refused.status).toBe(403)
    expect(JSON.parse(refused.text)).toEqual({ code: 'plan_required', message: 'Deep thinking is part of Pro.', feature: 'deepThinking' })
    const pro = await signIn('?plan=pro')
    expect((await postAs(pro, '/v0/ask', { question: 'q', thinking: true })).status).toBe(200)
    expect(await balanceOf(pro.cookie)).toBe(1002 - 20)
    expect(await (await fetch(`${base}/v0/billing`, { headers: { cookie: pro.cookie } })).json()).toMatchObject({ plan: 'pro_monthly', status: 'active' })
  })

  test('a streamed refusal of the rule, the file or the idea is its failed step and the error line', async () => {
    const session = await signIn()
    const draft = lines((await postAs(session, '/v0/strategies/draft', { idea: 'buy if tomorrow is up' }, 'application/x-ndjson')).text)
    expect(draft.at(-2)).toEqual({ type: 'step', id: 's2', state: 'failed', detail: "it needs tomorrow's price" })
    expect(draft.at(-1)).toMatchObject({ type: 'error', status: 422, code: 'rule_invalid' })
    const file = lines((await postAs(session, '/v0/trades/analyse', { name: 'x.csv', text: 'symbol,qty\n' }, 'application/x-ndjson')).text)
    expect(file.at(-1)).toMatchObject({ type: 'error', status: 422, code: 'unreadable_file' })
  })

  test('a sleeping research engine opens the log with its warm-up and running updates, then answers', async () => {
    const session = await signIn('?brain=asleep')
    expect(await (await fetch(`${base}/v0/brain/status`, { headers: { cookie: session.cookie } })).json()).toEqual({ state: 'asleep', etaSeconds: null })
    const got = lines((await postAs(session, '/v0/ask', { question: 'How did INFOSYS do?' }, 'application/x-ndjson')).text)
    expect(got[0]).toEqual({ type: 'step', id: 'w', label: 'Waking the research engine', state: 'running' })
    const updates = got.filter((l) => l.id === 'w' && l.state === 'running' && l.detail)
    expect(updates.length).toBeGreaterThan(2)
    expect(updates[0].detail).toMatch(/^\d+ s so far$/)
    expect(got.find((l) => l.id === 'w' && l.state === 'done').detail).toMatch(/^ready after /)
    expect(got.at(-1).type).toBe('result')
    expect(await (await fetch(`${base}/v0/brain/status`, { headers: { cookie: session.cookie } })).json()).toEqual({ state: 'ready', etaSeconds: null })
  }, 20_000)
})

describe('mock engine market for the cockpit (UI-SPEC D-67)', () => {
  test('a market sign-in gets history, stats and breadth; a quiet one keeps empty history', async () => {
    const quiet = await signIn()
    expect((await (await fetch(`${base}/v0/candles/TCS?interval=5m`, { headers: { cookie: quiet.cookie } })).json()).bars).toEqual([])
    const open = await signIn('?market=open')
    const bars = (await (await fetch(`${base}/v0/candles/TCS?interval=5m`, { headers: { cookie: open.cookie } })).json()).bars
    expect(bars.length).toBeGreaterThan(20)
    expect(bars[0]).toEqual({ t: expect.any(Number), o: expect.any(Number), h: expect.any(Number), l: expect.any(Number), c: expect.any(Number), v: expect.any(Number) })
    const markets = await (await fetch(`${base}/v0/markets`, { headers: { cookie: open.cookie } })).json()
    expect(markets.indices.map((q: { symbol: string }) => q.symbol)).toEqual(['NIFTY 50', 'NIFTY BANK', 'SENSEX', 'INDIA VIX'])
    expect(markets.breadth.advances + markets.breadth.declines + markets.breadth.unchanged).toBe(markets.universe)
  })

  test('a preview blocks an order over 10% of capital with a plain reason, and a market order fills', async () => {
    const open = await signIn('?market=open')
    const order = { accountId: 'demo-account', symbol: 'RELIANCE', side: 'buy', product: 'intraday', kind: 'market', qty: 2000, validity: 'day' }
    const preview = JSON.parse((await postAs(open, '/v0/orders/preview', order)).text)
    const value = preview.limits.find((l: { id: string }) => l.id === 'max_order_value')
    expect(value.pass).toBe(false)
    expect(value.reason).toMatch(/^This order is \d+\.\d% of the account's capital; the limit is 10%\.$/)
    expect((await postAs(open, '/v0/orders', order)).status).toBe(422)
    const placed = await postAs(open, '/v0/orders', { ...order, qty: 5 })
    expect(JSON.parse(placed.text)).toMatchObject({ status: 'working', qty: 5, filledQty: 0 })
    await new Promise((resolve) => setTimeout(resolve, 900))
    const trades = await (await fetch(`${base}/v0/trades?account=demo-account`, { headers: { cookie: open.cookie } })).json()
    expect(trades.items).toHaveLength(1)
    expect(trades.items[0]).toMatchObject({ symbol: 'RELIANCE', side: 'buy', qty: 5 })
    expect(trades.items[0].charges).toBeGreaterThan(0)
  })
})

describe('mock engine plans and gates (contract section 9)', () => {
  test('a question that runs out of credits pauses with its resume id, and resuming after a top-up finishes it', async () => {
    const session = await signIn('?plan=free&credits=5')
    const first = lines((await postAs(session, '/v0/ask', { question: 'How did RELIANCE do?' }, 'application/x-ndjson')).text)
    const pause = first.at(-1)
    expect(pause).toMatchObject({ type: 'paused', reason: 'credits', spent: 3, estimate: 7 })
    expect(await balanceOf(session.cookie)).toBe(2)
    expect((await postAs(await signIn(), '/v0/ask/resume', { resume: pause.resume })).status).toBe(404)
    const resumed = lines((await postAs(session, '/v0/ask/resume', { resume: pause.resume }, 'application/x-ndjson')).text)
    expect(resumed.at(-1)).toMatchObject({ type: 'paused', spent: 3 })
  })

  test('with a phone check on, the trial waits for a verified number and is granted once', async () => {
    const session = await signIn('?user=new&sms=1')
    const wallet = async () => (await fetch(`${base}/v0/billing`, { headers: { cookie: session.cookie } })).json()
    expect(await wallet()).toMatchObject({ trialPending: true, balance: 0 })
    expect((await postAs(session, '/v0/me/phone/verify', { code: '246810' })).status).toBe(404)
    const sent = await postAs(session, '/v0/me/phone', { phone: '+91 98765-43210' })
    expect([sent.status, JSON.parse(sent.text)]).toEqual([202, { expiresInSeconds: 600, resendInSeconds: 60 }])
    const wrong = await postAs(session, '/v0/me/phone/verify', { code: '111111' })
    expect([wrong.status, JSON.parse(wrong.text).message]).toEqual([400, 'That code is not right; 4 tries left.'])
    const right = await postAs(session, '/v0/me/phone/verify', { code: '246810' })
    expect([right.status, JSON.parse(right.text)]).toEqual([200, { credits: 30, balance: 30 }])
    expect(await wallet()).toMatchObject({ trialPending: false, balance: 30 })
    expect((await postAs(session, '/v0/me/phone/verify', { code: '246810' })).status).toBe(409)
    const without = await postAs(await signIn('?user=new'), '/v0/me/phone', { phone: '9876543210' })
    expect([without.status, JSON.parse(without.text).code]).toEqual([503, 'unavailable'])
  })

  test('memory lists the history newest first, and clearing it keeps the profile and watchlist', async () => {
    const session = await signIn()
    const read = async () => (await fetch(`${base}/v0/me/memory`, { headers: { cookie: session.cookie } })).json()
    const before = await read()
    expect(Object.keys(before).sort()).toEqual(['profile', 'questions', 'strategies', 'tradeChecks', 'watchlist'])
    expect(before.questions[0].t).toBeGreaterThan(before.questions[1].t)
    expect(before.tradeChecks[0]).toMatchObject({ broker: 'Zerodha', roundTrips: 69 })
    const cleared = await fetch(`${base}/v0/me/memory`, { method: 'DELETE', headers: { cookie: session.cookie, 'x-pb-csrf': session.csrf } })
    expect(cleared.status).toBe(204)
    expect(await read()).toEqual({ ...before, questions: [], strategies: [], tradeChecks: [] })
  })

  test('one paid answer at a time: a question or backtest while a question streams is refused with 409, then admitted', async () => {
    const session = await signIn()
    const headers = { cookie: session.cookie, 'x-pb-csrf': session.csrf, 'content-type': 'application/json', accept: 'application/x-ndjson' }
    const first = await fetch(`${base}/v0/ask`, { method: 'POST', headers, body: JSON.stringify({ question: 'How did RELIANCE do?' }) })
    const second = await postAs(session, '/v0/ask', { question: 'How did RELIANCE do this year?' })
    expect(second.status).toBe(409)
    expect(JSON.parse(second.text)).toMatchObject({ code: 'conflict', message: 'another answer of yours is running; it will finish first' })
    expect((await postAs(session, '/v0/strategies/backtest', { rule: { name: 'r', entry: 'close > sma(close, 200)' } })).status, 'a backtest waits too').toBe(409)
    await first.text()
    expect((await postAs(session, '/v0/ask', { question: 'How did RELIANCE do this year?' })).status).toBe(200)
  })

  test('resuming with no credits is refused calmly and keeps the question saved', async () => {
    const session = await signIn('?plan=free&credits=3')
    const pause = lines((await postAs(session, '/v0/ask', { question: 'How did RELIANCE do?' }, 'application/x-ndjson')).text).at(-1)
    expect(await balanceOf(session.cookie)).toBe(0)
    const refused = await postAs(session, '/v0/ask/resume', { resume: pause.resume })
    expect(refused.status).toBe(402)
    expect(JSON.parse(refused.text)).toMatchObject({ code: 'payment_required', message: 'You are out of credits.' })
    expect((await postAs(await signIn(), '/v0/ask/resume', { resume: pause.resume })).status).toBe(404)
    expect((await postAs(session, '/v0/ask/resume', { resume: pause.resume })).status).toBe(402)
  })

  test('the first Trade check is free for everyone, then 10 on every plan', async () => {
    const free = await signIn('?plan=free&credits=15')
    const file = { name: 'x.csv', text: 'symbol,side,quantity,price,time\n' }
    expect((await postAs(free, '/v0/trades/analyse', file)).status).toBe(200)
    expect(await balanceOf(free.cookie)).toBe(15)
    expect(await (await fetch(`${base}/v0/billing`, { headers: { cookie: free.cookie } })).json()).toMatchObject({ costs: { firstTradeCheckFree: false } })
    expect((await postAs(free, '/v0/trades/analyse', file)).status).toBe(200)
    expect(await balanceOf(free.cookie)).toBe(5)
    expect((await postAs(free, '/v0/trades/analyse', file)).status).toBe(402)
  })

  test('a free plan sees the top 5 of each list with the locked counts, and alerts 30 minutes late', async () => {
    const free = await signIn('?plan=free')
    const edge = await (await fetch(`${base}/v0/edge`, { headers: { cookie: free.cookie } })).json()
    expect(edge.call.buy).toHaveLength(5)
    expect(edge.call).toMatchObject({ lockedBuy: 20, lockedSell: 20 })
    expect((await (await fetch(`${base}/v0/alerts`, { headers: { cookie: free.cookie } })).json()).delayedMinutes).toBe(30)
    const owner = await signIn()
    expect((await (await fetch(`${base}/v0/edge`, { headers: { cookie: owner.cookie } })).json()).call.buy).toHaveLength(25)
  })

  test("a free plan's past days keep their result and each list's top 5 without sector or weight, and no report", async () => {
    const free = await signIn('?plan=free')
    const day = (await (await fetch(`${base}/v0/edge/history/2025`, { headers: { cookie: free.cookie } })).json()).days.find((d: { session: string }) => d.session === '2025-03-04')
    expect(day).toMatchObject({ netBps: expect.any(Number), lockedBuy: 20, lockedSell: 20, dropped: [], report: [] })
    expect(Object.keys(day.buy[0]).sort()).toEqual(['movePct', 'symbol', 'vsAveragePct'])
    const owner = await signIn()
    const full = (await (await fetch(`${base}/v0/edge/history/2025`, { headers: { cookie: owner.cookie } })).json()).days.find((d: { session: string }) => d.session === '2025-03-04')
    expect([full.buy.length, full.lockedBuy, full.report.length > 0]).toEqual([25, undefined, true])
  })

  test("a free plan's analysis keeps the outlook only for the lists' free top 5", async () => {
    const free = await signIn('?plan=free')
    const analyse = async (symbol: string, cookie: string) => (await fetch(`${base}/v0/analyse/${symbol}`, { headers: { cookie } })).json()
    const locked = await analyse('RELIANCE', free.cookie)
    expect(locked.pBeatMarketToday).toBeUndefined()
    expect(locked.reasons[0]).toEqual({ kind: 'outlook', text: "Morning Edge: this stock's outlook is part of Pro. Free shows it for today's top 5 on each list." })
    expect((await analyse('CIPLA', free.cookie)).pBeatMarketToday).toBe(0.5523)
    expect((await analyse('RELIANCE', (await signIn()).cookie)).pBeatMarketToday).toBe(0.5523)
  })

  test('a free plan keeps one watchlist of up to 15 symbols, and the refusal names Pro', async () => {
    const free = await signIn('?plan=free')
    const put = (lists: unknown) => fetch(`${base}/v0/watchlists`, { method: 'PUT', headers: { cookie: free.cookie, 'x-pb-csrf': free.csrf, 'content-type': 'application/json' }, body: JSON.stringify({ lists }) })
    expect((await put([{ name: 'A', symbols: ['TCS'] }])).status).toBe(200)
    const refused = await put([{ name: 'A', symbols: [] }, { name: 'B', symbols: [] }])
    expect(refused.status).toBe(400)
    expect((await refused.json()).message).toBe('Your plan holds 1 watchlist of up to 15 symbols; Pro holds 10 watchlists of up to 50 symbols.')
  })
})
