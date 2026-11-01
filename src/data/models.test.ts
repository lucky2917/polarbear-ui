import { afterEach, describe, expect, test, vi } from 'vitest'
import { fetchAnalysis, fetchEdgeLive, fetchTrackRecord, parseAlerts, parseAnalysis, parseEdgeDay, parseEdgeLive, parseTrackRecord } from './models.ts'

const CALL = {
  madeT: 1_793_331_375_000,
  model: 'edge-2026-10-21',
  dataThrough: '2026-10-29',
  stocks: 500,
  buy: [{ symbol: 'CIPLA', chance: 0.5523, weight: 0.0622, sector: 'NIFTY PHARMA' }],
  sell: [{ symbol: 'KISSHT', chance: 0.3717 }],
  dropped: [{ symbol: 'KRN', side: 'sell', gapPct: -4.99 }],
}

describe('parseEdgeDay', () => {
  test('a session with lists needs its call', () => {
    for (const status of ['preview', 'final', 'final_unchecked']) {
      expect(parseEdgeDay({ session: '2026-10-30', status, call: CALL })?.status).toBe(status)
      expect(parseEdgeDay({ session: '2026-10-30', status })).toBeNull()
    }
  })

  test('a session without lists must not carry a call', () => {
    for (const status of ['none', 'unreadable']) {
      expect(parseEdgeDay({ session: '2026-10-26', status })?.status).toBe(status)
      expect(parseEdgeDay({ session: '2026-10-26', status, call: CALL })).toBeNull()
    }
  })

  test('a chance outside 0 to 1 or an unknown side is unreadable', () => {
    const badChance = { ...CALL, buy: [{ symbol: 'CIPLA', chance: 55.2 }] }
    const badSide = { ...CALL, dropped: [{ symbol: 'KRN', side: 'short', gapPct: -4.99 }] }
    expect(parseEdgeDay({ session: '2026-10-30', status: 'final', call: badChance })).toBeNull()
    expect(parseEdgeDay({ session: '2026-10-30', status: 'final', call: badSide })).toBeNull()
    expect(parseEdgeDay({ session: '2026-10-30', status: 'maybe' })).toBeNull()
  })
})

test('parseAlerts reads both kinds and refuses a malformed item', () => {
  const filing = { kind: 'filing', symbol: 'JIOFIN', t: 1, text: 'capital filing', category: 'capital', mood: 0.02 }
  const risk = { kind: 'risk', symbol: 'TCS', t: 2, text: 'big-move risk', risk: 0.0334 }
  expect(parseAlerts({ items: [risk, filing], next: null })).toHaveLength(2)
  expect(parseAlerts({ items: [{ ...risk, risk: 3.34 }], next: null })).toBeNull()
  expect(parseAlerts({ items: [{ ...filing, kind: 'news' }], next: null })).toBeNull()
})

test('parseTrackRecord accepts a record before its first scored session', () => {
  expect(parseTrackRecord({ edge: { sessions: 0, bySession: [] } })?.edge.sessions).toBe(0)
  const scored = {
    scoredT: 1,
    edge: { sessions: 1, netBpsPerTrade: 51.2, bySession: [{ session: '2026-10-29', netBps: 51.2, buysBeat: 0.64, sellsLagged: 0.56, said: 0.58 }] },
    bigMove: { calls: 4, said: 0.044, happened: 0 },
  }
  expect(parseTrackRecord(scored)?.edge.bySession).toHaveLength(1)
  expect(parseTrackRecord({ edge: { sessions: 1, bySession: [{ session: 'x' }] } })).toBeNull()
})

describe('parseAnalysis', () => {
  const ok = {
    symbol: 'CIPLA',
    status: 'ok',
    asofT: 1,
    horizons: [{ minutes: 30, lowPct: -0.42, medianPct: 0.03, highPct: 0.51 }],
    reasons: [{ kind: 'outlook', text: 'Morning Edge', sign: '+' }],
    computedT: 2,
    cached: false,
  }

  test('an ok analysis needs ordered ranges', () => {
    expect(parseAnalysis(ok)?.status).toBe('ok')
    expect(parseAnalysis({ ...ok, horizons: [] })).toBeNull()
    expect(parseAnalysis({ ...ok, horizons: [{ minutes: 30, lowPct: 1, medianPct: 0, highPct: 2 }] })).toBeNull()
  })

  test('an abstention needs no numbers', () => {
    expect(parseAnalysis({ symbol: 'SBIN', status: 'abstain_no_data', computedT: 2, cached: true })?.status).toBe('abstain_no_data')
  })

  test('a reason sign is only + or -', () => {
    expect(parseAnalysis({ ...ok, reasons: [{ kind: 'x', text: 'y', sign: 'up' }] })).toBeNull()
  })
})

describe('fetching', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stub(status: number, body: unknown) {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
    vi.stubGlobal('document', { cookie: '' })
  }

  test('a core error code becomes the analysis state', async () => {
    stub(503, { code: 'core_busy', message: 'busy' })
    expect(await fetchAnalysis('TCS')).toEqual({ state: 'core_busy' })
  })

  test('an analysis that does not parse is unreadable', async () => {
    stub(200, { symbol: 'TCS', status: 'up' })
    expect(await fetchAnalysis('TCS')).toEqual({ state: 'unreadable' })
  })

  test('other errors are left to the error boundary', async () => {
    stub(401, { code: 'unauthenticated', message: 'sign in' })
    await expect(fetchAnalysis('TCS')).rejects.toThrow('sign in')
  })

  test('a track record core has not written yet is an empty one', async () => {
    stub(404, { code: 'not_found', message: 'not yet' })
    expect((await fetchTrackRecord())?.edge.sessions).toBe(0)
  })
})

describe('parseEdgeDay locked counts', () => {
  test("a free plan's locked rows are whole counts", () => {
    expect(parseEdgeDay({ session: '2026-10-30', status: 'final', call: { ...CALL, lockedBuy: 20, lockedSell: 20 } })?.call?.lockedBuy).toBe(20)
    expect(parseEdgeDay({ session: '2026-10-30', status: 'final', call: { ...CALL, lockedBuy: -1 } })).toBeNull()
    expect(parseEdgeDay({ session: '2026-10-30', status: 'final', call: { ...CALL, lockedSell: 2.5 } })).toBeNull()
  })
})

const LIVE = {
  session: '2026-11-02',
  asOfT: 1_793_600_000_000,
  picks: 50,
  priced: 48,
  universe: 500,
  universePriced: 496,
  netBps: 12.4,
  leadersMove: 0.0062,
  laggardsMove: -0.0031,
  average: 0.0012,
  leadersBeating: 0.64,
  laggardsLagging: 0.58,
  said: 0.553,
  byPick: [{ symbol: 'CIPLA', side: 'buy', move: 0.012, ltp: 137_000 }, { symbol: 'KRN', side: 'sell', move: null, ltp: null }],
}

describe('parseEdgeLive', () => {
  test('a scored answer needs every score, and moves within the cap', () => {
    expect(parseEdgeLive(LIVE)?.netBps).toBe(12.4)
    expect(parseEdgeLive({ ...LIVE, netBps: undefined })).toBeNull()
    expect(parseEdgeLive({ ...LIVE, leadersBeating: 64 })).toBeNull()
    expect(parseEdgeLive({ ...LIVE, average: '0.1' })).toBeNull()
    expect(parseEdgeLive({ ...LIVE, byPick: [{ symbol: 'CIPLA', side: 'buy', move: 0.3, ltp: 1 }] })).toBeNull()
    expect(parseEdgeLive({ ...LIVE, byPick: [{ symbol: 'CIPLA', side: 'long', move: 0.01, ltp: 1 }] })).toBeNull()
  })

  test('a waiting answer needs only its reason, and its picks default to none', () => {
    const waiting = parseEdgeLive({ session: '2026-11-02', asOfT: 1, waiting: 'The market opens at 09:15.' })
    expect(waiting).toEqual({ session: '2026-11-02', asOfT: 1, waiting: 'The market opens at 09:15.', byPick: [] })
    expect(parseEdgeLive({ session: '2026-11-02', waiting: 'x' })).toBeNull()
  })
})

describe('fetchEdgeLive', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stub(status: number, body: unknown) {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
    vi.stubGlobal('document', { cookie: '' })
  }

  test('asks for the session and never rejects, so the refresh goes on', async () => {
    stub(200, LIVE)
    expect(await fetchEdgeLive('2026-11-02')).toMatchObject({ state: 'ready' })
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/v0/edge/live?session=2026-11-02')
    stub(404, { code: 'not_found', message: 'no route' })
    expect(await fetchEdgeLive('2026-11-02')).toEqual({ state: 'missing' })
    stub(200, { session: '2026-11-02' })
    expect(await fetchEdgeLive('2026-11-02')).toEqual({ state: 'unreadable' })
    stub(503, { code: 'unavailable', message: 'down' })
    expect(await fetchEdgeLive('2026-11-02')).toEqual({ state: 'failed' })
  })
})
