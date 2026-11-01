// Just enough of the engine's market and paper-trading surface for the screens to render
// against the mock in CI: one demo account, empty books and canned previews. Trading flows
// themselves are tested against the real engine in sim mode (UI-SPEC D-14), so nothing here
// fills orders or moves prices.

import { readFileSync } from 'node:fs'
import type { IncomingMessage, Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import type { Account, Msg, OrderPreview, Pipeline, Profile, SymbolInfo } from '../src/data/contract.ts'

const UNIVERSE: string[] = Object.keys(JSON.parse(readFileSync(new URL('./fixtures/universe.json', import.meta.url), 'utf8')))
const SEARCH_LIMIT = 20
const RUPEES_10_LAKH = 10_00_000 * 100

export const DEMO_ACCOUNT: Account = {
  id: 'demo-account',
  name: 'Mock account',
  profile: 'balanced',
  startingCapital: RUPEES_10_LAKH,
  equity: RUPEES_10_LAKH,
  cash: RUPEES_10_LAKH,
  usedMargin: 0,
  availableMargin: RUPEES_10_LAKH,
  dayPnl: 0,
  totalPnl: 0,
  realisedPnlToday: 0,
  chargesToday: 0,
  exposurePct: 0,
  maxDrawdownPct: 0,
  tradesTotal: 0,
  catchingUp: false,
}

const PROFILES: Profile[] = [
  { id: 'balanced', name: 'Balanced', limits: [{ id: 'max_order_value', name: 'Max order value', limit: 10, unit: 'percent' }] },
]

const info = (symbol: string): SymbolInfo => ({ symbol, name: `Mock ${symbol}`, sector: 'Mock sector', tickSize: 5 })

const page = <T>(items: T[]) => ({ items, next: null })

function preview(qty: number): OrderPreview {
  const zero = { brokerage: 0, stt: 0, exchange: 0, sebi: 0, stamp: 0, gst: 0, ipft: 0, total: 0 }
  return {
    value: qty * 100_000,
    charges: zero,
    margin: qty * 20_000,
    availableCash: RUPEES_10_LAKH,
    limits: [{ id: 'max_order_value', name: 'Max order value', limit: 10, value: 0.1, unit: 'percent', pass: true }],
  }
}

const PIPELINE: Pipeline = {
  t: 0,
  inputs: 0,
  clients: 1,
  tick: { count: 0 },
  order: { count: 0 },
  feedLag: { count: 0 },
  flush: { count: 0 },
  ledger: { count: 0 },
  core: { running: false },
}

type Reply = { status: number; body?: unknown }

/** The reply for a market or trading route, or undefined when the route is not one of them. */
export function tradingRoute(method: string, url: URL, body: unknown): Reply | undefined {
  const path = url.pathname
  const route = `${method} ${path}`
  if (route === 'GET /v0/accounts') return { status: 200, body: page([DEMO_ACCOUNT]) }
  if (route === 'GET /v0/profiles') return { status: 200, body: page(PROFILES) }
  if (route === 'GET /v0/watchlists') return { status: 200, body: { lists: [] } }
  if (route === 'PUT /v0/watchlists') return { status: 200, body }
  if (route === 'GET /v0/symbols') {
    const list = url.searchParams.get('list')
    const q = (url.searchParams.get('q') ?? '').toUpperCase()
    const symbols = list ? list.split(',').filter(Boolean) : UNIVERSE.filter((s) => q && s.startsWith(q)).slice(0, SEARCH_LIMIT)
    return { status: 200, body: page(symbols.map(info)) }
  }
  if (route === 'POST /v0/orders/preview') {
    const qty = (body as { qty?: number } | undefined)?.qty ?? 1
    return { status: 200, body: preview(qty) }
  }
  if (route === 'POST /v0/orders') return { status: 503, body: { code: 'unavailable', message: 'The mock engine places no orders.' } }
  if (route === 'GET /v0/orders' || route === 'GET /v0/trades' || route === 'GET /v0/news') return { status: 200, body: page([]) }
  if (route === 'GET /v0/pipeline') return { status: 200, body: { ...PIPELINE, t: Date.now() } }
  if (route === 'GET /v0/markets') {
    const breadth = { advances: 0, declines: 0, unchanged: 0, week52Highs: 0, week52Lows: 0 }
    return { status: 200, body: { t: Date.now(), universe: 0, indices: [], breadth, sectors: [], gainers: [], losers: [], mostActive: [] } }
  }
  if (route === 'GET /v0/portfolio') {
    const range = url.searchParams.get('range') ?? '1m'
    return { status: 200, body: { accountId: DEMO_ACCOUNT.id, range, equity: [], nifty: [], allocation: [], limits: [] } }
  }
  if (method === 'GET' && path.startsWith('/v0/candles/')) {
    const symbol = decodeURIComponent(path.slice('/v0/candles/'.length))
    return { status: 200, body: { symbol, interval: url.searchParams.get('interval') ?? '5m', bars: [] } }
  }
  if (method === 'GET' && path.startsWith('/v0/stats/')) return { status: 200, body: { symbol: decodeURIComponent(path.slice('/v0/stats/'.length)) } }
  if (path.startsWith('/v0/layouts/')) return { status: 200, body: method === 'PUT' ? body : { indicators: [], drawings: [] } }
  return undefined
}

function snapshotItems(topics: string[]): Msg[] {
  const items: Msg[] = []
  if (topics.includes('accounts')) items.push({ type: 'account', account: DEMO_ACCOUNT })
  if (topics.includes('session')) items.push({ type: 'session', phase: 'closed', nextChange: Date.now() + 3_600_000 })
  return items
}

/**
 * The stream at `/v0/stream` for signed-in sessions: snapshots of the demo account and a closed session, unless
 * `market` takes the socket over for a sign-in that watches the synthetic market.
 */
export function attachStream(server: Server, signedIn: (req: IncomingMessage) => boolean, market: (ws: WebSocket, req: IncomingMessage) => boolean): void {
  const wss = new WebSocketServer({ noServer: true })
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url ?? '/', 'http://mock').pathname !== '/v0/stream' || !signedIn(req)) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (market(ws, req)) return
      ws.on('message', (data) => {
        let msg: { op?: string; topics?: string[]; t?: number }
        try {
          msg = JSON.parse(String(data))
        } catch {
          return
        }
        if (msg.op === 'ping') ws.send(JSON.stringify({ type: 'pong', t: msg.t, serverT: Date.now() }))
        if (msg.op === 'snapshot' && msg.topics) ws.send(JSON.stringify({ type: 'snapshot', topics: msg.topics, items: snapshotItems(msg.topics) }))
      })
    })
  })
}
