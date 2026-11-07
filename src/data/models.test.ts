import { afterEach, describe, expect, test, vi } from 'vitest'
import { fetchAnalysis, fetchEdgeHistory, fetchEdgeHistoryYear, fetchEdgeLive, fetchTrackRecord, parseAlerts, parseAnalysis, parseEdgeDay, parseEdgeHistory, parseEdgeHistoryYear, parseEdgeLive, parseTrackRecord } from './models.ts'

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
    stub(403, { code: 'plan_required', message: 'The live score is part of Pro.', feature: 'fullPredictions' })
    expect(await fetchEdgeLive('2026-11-02')).toEqual({ state: 'locked' })
  })
})

const SUMMARY = {
  sessions: 248,
  netBps: 22.9,
  totalBps: 5680,
  t: 6.6,
  winningDays: 0.67,
  best: { session: '2025-03-04', netBps: 210.1 },
  worst: { session: '2025-04-07', netBps: -131.6 },
}

const INDEX = {
  updatedAt: '2026-11-06T21:10:00',
  costBps: 10.63,
  liveFrom: '2026-10-22',
  method: ['Backtest days (before 22 Oct 2026) were rebuilt later.', 'Live days (from 22 Oct 2026) are the lists published each morning before 09:15, unchanged.'],
  years: [{ year: 2025, backtest: SUMMARY, live: { sessions: 0 } }],
  backtest: SUMMARY,
  live: { sessions: 0 },
}

const DAY = {
  session: '2025-01-01',
  kind: 'backtest',
  model: 'learned 2016 to 2023, checked on 2024',
  grossBps: 40.63,
  netBps: 30,
  buySideBps: 35,
  sellSideBps: 46.26,
  buy: [{ symbol: 'INFY', sector: 'NIFTY IT', weight: 0.04, movePct: 0.5, vsAveragePct: 0.35 }],
  sell: [{ symbol: 'TATASTEEL', sector: 'NIFTY METAL', weight: 0.04, movePct: -0.31, vsAveragePct: -0.46 }],
  dropped: [{ symbol: 'SBIN', side: 'buy', gapPct: 1.8 }],
  market: { niftyPct: 0.21, averagePct: 0.15, stocks: 500, sectors: { 'NIFTY IT': 0.4 } },
  report: ['Made 30 bps after charges (+0.30%).'],
}

const YEAR = { year: 2025, costBps: 10.63, backtest: SUMMARY, live: { sessions: 0 }, days: [DAY] }

describe('parseEdgeHistory', () => {
  test('reads the index, a summary with no days and one without t', () => {
    expect(parseEdgeHistory(INDEX)?.live).toEqual({ sessions: 0 })
    const noT = { ...SUMMARY, t: undefined }
    expect(parseEdgeHistory({ ...INDEX, years: [{ year: 2025, backtest: noT, live: SUMMARY }] })?.years[0].backtest.t).toBeUndefined()
  })

  test('a malformed index is unreadable', () => {
    expect(parseEdgeHistory({ ...INDEX, backtest: undefined })).toBeNull()
    expect(parseEdgeHistory({ ...INDEX, method: 'rebuilt later' })).toBeNull()
    expect(parseEdgeHistory({ ...INDEX, live: { sessions: -1 } })).toBeNull()
    expect(parseEdgeHistory({ ...INDEX, years: [{ year: 2025, backtest: { ...SUMMARY, winningDays: 67 }, live: { sessions: 0 } }] })).toBeNull()
    expect(parseEdgeHistory({ ...INDEX, backtest: { ...SUMMARY, best: { session: 'March 4', netBps: 1 } } })).toBeNull()
    // A year's days are summed by kind; the old blended summary alone is not enough.
    expect(parseEdgeHistory({ ...INDEX, years: [{ year: 2025, summary: SUMMARY }] })).toBeNull()
    expect(parseEdgeHistory({ ...INDEX, updatedAt: 1_793_331_375_000 })).toBeNull()
  })
})

describe('parseEdgeHistoryYear', () => {
  test('reads a day without its optional fields', () => {
    const live = { ...DAY, model: undefined, kind: 'live', madeAt: '2026-10-22T09:06:20', buy: [{ symbol: 'INFY', weight: 0.04, movePct: 0.5, vsAveragePct: 0.35 }], market: { averagePct: 0.1, stocks: 500, sectors: {} } }
    const day = parseEdgeHistoryYear({ ...YEAR, days: [DAY, live] })?.days[1]
    expect(day?.madeAt).toBe('2026-10-22T09:06:20')
    expect([day?.model, day?.buy[0].sector, day?.market.niftyPct]).toEqual([undefined, undefined, undefined])
  })

  test("reads a free plan's day: picks without sector or weight, no report, and the locked counts", () => {
    const free = { ...DAY, buy: [{ symbol: 'INFY', movePct: 0.5, vsAveragePct: 0.35 }], dropped: [], report: [], lockedBuy: 20, lockedSell: 20 }
    const day = parseEdgeHistoryYear({ ...YEAR, days: [free] })?.days[0]
    expect([day?.buy[0].weight, day?.lockedBuy, day?.lockedSell]).toEqual([undefined, 20, 20])
    expect(parseEdgeHistoryYear({ ...YEAR, days: [{ ...free, lockedBuy: -1 }] })).toBeNull()
  })

  test('a malformed day makes the year unreadable', () => {
    const bad = [
      { ...DAY, kind: 'paper' },
      { ...DAY, session: '2025-13-45' },
      { ...DAY, netBps: '30' },
      { ...DAY, buy: [{ ...DAY.buy[0], weight: 4 }] },
      { ...DAY, report: 'Made 30 bps' },
      { ...DAY, madeAt: '09:06' },
      { ...DAY, market: { ...DAY.market, sectors: { 'NIFTY IT': 'up' } } },
    ]
    for (const day of bad) expect(parseEdgeHistoryYear({ ...YEAR, days: [day] })).toBeNull()
    expect(parseEdgeHistoryYear({ ...YEAR, days: undefined })).toBeNull()
    expect(parseEdgeHistoryYear({ year: 2025, costBps: 10.63, summary: SUMMARY, days: [DAY] })).toBeNull()
  })
})

describe('fetchEdgeHistoryYear', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stub(status: number, body: unknown) {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
    vi.stubGlobal('document', { cookie: '' })
  }

  test('asks for the year and tells a missing year from an unreadable one', async () => {
    stub(200, YEAR)
    expect(await fetchEdgeHistoryYear('2025')).toMatchObject({ state: 'ready' })
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/v0/edge/history/2025')
    stub(404, { code: 'not_found', message: 'core has not written this yet' })
    expect(await fetchEdgeHistoryYear('2019')).toEqual({ state: 'missing' })
    stub(400, { code: 'bad_request', message: 'a year is four digits, like 2025' })
    expect(await fetchEdgeHistoryYear('20x5')).toEqual({ state: 'missing' })
    stub(503, { code: 'core_unavailable', message: "core's file could not be read" })
    expect(await fetchEdgeHistoryYear('2025')).toEqual({ state: 'unreadable' })
    stub(200, { year: 2025 })
    expect(await fetchEdgeHistoryYear('2025')).toEqual({ state: 'unreadable' })
  })

  test('other failures, a signed-out 401 included, are left to the screen to retry', async () => {
    stub(502, { code: 'unknown', message: 'Bad Gateway' })
    await expect(fetchEdgeHistoryYear('2025')).rejects.toThrow('Bad Gateway')
    stub(401, { code: 'unauthenticated', message: 'Sign in required.' })
    await expect(fetchEdgeHistoryYear('2025')).rejects.toThrow('Sign in required.')
    stub(200, INDEX)
    expect(await fetchEdgeHistory()).toMatchObject({ state: 'ready' })
  })
})
