// The cockpit's market for sign-ins with `?market=open` or `?market=closed` (UI-SPEC D-67): the synthetic market's
// quotes, depth, candles and indices on the stream, the market routes, and a minimal paper desk that fills market
// orders at the touch so the order ticket's status can be seen. Every other session keeps the quiet mock.

import type { WebSocket } from 'ws'
import type { Account, Alert, Bar, EdgeDay, Feature, Interval, LimitCheck, LimitUsage, Msg, Order, OrderEvent, OrderPreview, OrderRequest, Position, SymbolInfo, Trade } from '../src/data/contract.ts'
import { Market, type MarketMode } from './market.ts'
import { gateAlerts, LATEST_SESSION, mockAlerts, mockAnalyse, mockEdge, mockEdgeLive } from './models.ts'
import { leg } from './platform.ts'
import { DEMO_ACCOUNT } from './trading.ts'

const TICK_MS = 400
const FILL_MS = 600
const INDICES = ['NIFTY 50', 'NIFTY BANK', 'SENSEX', 'INDIA VIX']
const UNIVERSE = ['RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS', 'SBIN', 'BHARTIARTL', 'ITC', 'LT', 'AXISBANK', 'CIPLA', 'HINDALCO', 'ONGC', 'TECHM',
  'HCLTECH', 'EICHERMOT', 'M&M', 'BAJAJFINSV', 'GAIL', 'IOC', 'DMART', 'KOTAKBANK', 'MARUTI', 'SUNPHARMA', 'TATASTEEL', 'WIPRO', 'ADANIENT', 'ULTRACEMCO']
const MINUTE = 60_000
const IST = 19_800_000
const STEP: Partial<Record<Interval, number>> = { '1m': 1, '5m': 5, '15m': 15, '1h': 60 }
// The balanced profile's limits, as the engine's config/profiles.toml sets them.
const MAX_ORDER_PCT = 10
const MAX_OPEN = 10
const DAILY_LOSS_PCT = 1.5

type Reply = { status: number; body?: unknown }
type Desk = { mode: MarketMode; account: Account; orders: Map<string, Order>; positions: Map<string, Position>; trades: Trade[] }
type Socket = { ws: WebSocket; session: string; topics: Set<string> }

const istToday = (now: number) => new Date(now + IST).toISOString().slice(0, 10)
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } })
const positionId = (p: Pick<Position, 'symbol' | 'product'>) => `${p.symbol}|${p.product}`

export function createCockpit() {
  const market = new Market()
  const desks = new Map<string, Desk>()
  const sockets = new Set<Socket>()
  const forming = new Map<string, Bar>()
  let seq = 0

  function send(session: string, msg: Msg) {
    for (const s of sockets) if (s.session === session) s.ws.send(JSON.stringify(msg))
  }

  function mode(session: string): MarketMode | undefined {
    return desks.get(session)?.mode
  }

  function info(symbol: string, m: MarketMode): SymbolInfo {
    const q = market.quote(symbol, m)
    return { symbol, name: `Mock ${symbol}`, sector: 'Mock sector', tickSize: 5, ltp: q.ltp, prevClose: q.prevClose }
  }

  /** The bar forming now for a candles topic: the history's last bar, moved by every tick since. */
  function formingBar(symbol: string, interval: Interval, m: MarketMode): Bar | undefined {
    const key = `${symbol}|${interval}`
    const step = (STEP[interval] ?? 0) * MINUTE
    const ltp = market.quote(symbol, m).ltp
    let bar = forming.get(key) ?? market.bars(symbol, interval, m).at(-1)
    if (!bar) return undefined
    if (step && Date.now() >= bar.t + step) bar = { t: bar.t + step, o: bar.c, h: bar.c, l: bar.c, c: bar.c, v: 0 }
    bar = { ...bar, h: Math.max(bar.h, ltp), l: Math.min(bar.l, ltp), c: ltp, v: bar.v + 900 }
    forming.set(key, bar)
    return bar
  }

  function topicItems(topic: string, s: Socket, m: MarketMode): Msg[] {
    const desk = desks.get(s.session)!
    if (topic.startsWith('quote:')) return [{ type: 'quote', ...market.quote(topic.slice(6), m) }]
    if (topic.startsWith('depth:')) return [{ type: 'depth', ...market.depth(topic.slice(6), m) }]
    if (topic === 'indices') return INDICES.map((i) => ({ type: 'quote', ...market.quote(i, m) }))
    if (topic === 'session') return [{ type: 'session', ...market.session(m, Date.now()) }]
    if (topic === 'accounts') return [{ type: 'account', account: desk.account }]
    if (topic === 'orders') return [...desk.orders.values()].map((order) => ({ type: 'order', order }))
    if (topic === 'positions') return [...desk.positions.values()].map((position) => ({ type: 'position', position }))
    if (topic === 'feeds') return [{ type: 'feed', feed: { source: 'sim', state: 'live', lastMsgT: Date.now(), msgsPerSec: m === 'open' ? 64 : 0, reconnectsToday: 0 } }]
    return []
  }

  function tick() {
    const now = Date.now()
    const open = [...sockets].filter((s) => mode(s.session) === 'open')
    if (open.length === 0) return
    const watched = new Set<string>()
    for (const s of open) {
      for (const t of s.topics) if (t.startsWith('quote:')) watched.add(t.slice(6))
      if (s.topics.has('indices')) INDICES.forEach((i) => watched.add(i))
    }
    const moved = new Set(market.tick([...watched], now))
    for (const s of open) {
      for (const t of s.topics) {
        if (t.startsWith('quote:') && moved.has(t.slice(6))) s.ws.send(JSON.stringify({ type: 'quote', ...market.quote(t.slice(6), 'open') }))
        if (t.startsWith('depth:')) s.ws.send(JSON.stringify({ type: 'depth', ...market.depth(t.slice(6), 'open') }))
        if (t.startsWith('candles:')) {
          const [, symbol, interval] = t.split(':')
          const bar = formingBar(symbol, interval as Interval, 'open')
          if (bar) s.ws.send(JSON.stringify({ type: 'candle', symbol, interval, final: false, ...bar }))
        }
      }
      if (s.topics.has('indices')) for (const i of INDICES) if (moved.has(i)) s.ws.send(JSON.stringify({ type: 'quote', ...market.quote(i, 'open') }))
    }
  }
  setInterval(tick, TICK_MS).unref()

  function limitsFor(desk: Desk, value: number, opening: boolean): LimitCheck[] {
    const capital = desk.account.startingCapital
    const orderPct = (value / capital) * 100
    const open = [...desk.positions.values()].filter((p) => p.qty !== 0).length + (opening ? 1 : 0)
    const lossPct = Math.max(0, (-desk.account.dayPnl / capital) * 100)
    return [
      {
        id: 'max_order_value', name: 'Order value', limit: MAX_ORDER_PCT, value: orderPct, unit: 'percent', pass: orderPct <= MAX_ORDER_PCT,
        reason: orderPct > MAX_ORDER_PCT ? `This order is ${orderPct.toFixed(1)}% of the account's capital; the limit is ${MAX_ORDER_PCT}%.` : undefined,
      },
      { id: 'max_open_positions', name: 'Open positions', limit: MAX_OPEN, value: open, unit: 'count', pass: open <= MAX_OPEN },
      { id: 'daily_loss', name: "Today's loss", limit: DAILY_LOSS_PCT, value: lossPct, unit: 'percent', pass: lossPct < DAILY_LOSS_PCT },
    ]
  }

  function priceOf(order: OrderRequest, m: MarketMode): number {
    const q = market.quote(order.symbol, m)
    if (order.kind === 'limit' || order.kind === 'sl') return order.price ?? q.ltp
    return order.side === 'buy' ? q.ask! : q.bid!
  }

  function preview(desk: Desk, order: OrderRequest): OrderPreview {
    const value = priceOf(order, desk.mode) * order.qty
    const c = leg(order.side, order.product, value)
    const total = c.brokerage + c.stt + c.exchange + c.sebi + c.stamp + c.gst
    const margin = order.product === 'intraday' ? Math.round(value / 5) : value
    const held = desk.positions.get(positionId(order))?.qty ?? 0
    return {
      value,
      charges: { ...c, ipft: 0, total },
      margin,
      availableCash: desk.account.availableMargin,
      limits: limitsFor(desk, value, held === 0),
    }
  }

  function fill(session: string, desk: Desk, order: Order) {
    const price = order.side === 'buy' ? market.quote(order.symbol, desk.mode).ask! : market.quote(order.symbol, desk.mode).bid!
    const value = price * order.qty
    const c = leg(order.side, order.product, value)
    const charges = c.brokerage + c.stt + c.exchange + c.sebi + c.stamp + c.gst
    const now = Date.now()
    const filled: Order = { ...order, status: 'filled', filledQty: order.qty, avgFillPrice: price, updatedT: now }
    desk.orders.set(order.id, filled)
    const key = positionId(order)
    const before = desk.positions.get(key)
    const signed = order.side === 'buy' ? order.qty : -order.qty
    const qty = (before?.qty ?? 0) + signed
    const avgPrice = qty === 0 ? (before?.avgPrice ?? price) : before && Math.sign(before.qty) === Math.sign(signed) ? Math.round((before.avgPrice * before.qty + price * signed) / qty) : price
    const realised = before && Math.sign(before.qty) !== Math.sign(signed) ? (price - before.avgPrice) * Math.min(Math.abs(before.qty), order.qty) * Math.sign(before.qty) : 0
    const position: Position = {
      accountId: desk.account.id, symbol: order.symbol, product: order.product, qty, avgPrice, ltp: price,
      pnl: qty === 0 ? 0 : (price - avgPrice) * qty, dayPnl: qty === 0 ? 0 : (price - avgPrice) * qty, realisedPnl: (before?.realisedPnl ?? 0) + realised,
    }
    desk.positions.set(key, position)
    const trade: Trade = { id: `T${++seq}`, orderId: order.id, accountId: desk.account.id, symbol: order.symbol, side: order.side, product: order.product, qty: order.qty, price, charges, realisedPnl: realised, t: now, basis: 'live' }
    desk.trades.unshift(trade)
    desk.account = {
      ...desk.account,
      chargesToday: desk.account.chargesToday + charges,
      realisedPnlToday: desk.account.realisedPnlToday + realised,
      dayPnl: desk.account.dayPnl + realised - charges,
      cash: desk.account.cash - signed * price - charges,
      tradesTotal: desk.account.tradesTotal + 1,
    }
    send(session, { type: 'order', order: filled })
    send(session, { type: 'position', position })
    send(session, { type: 'account', account: desk.account })
  }

  function place(session: string, desk: Desk, body: OrderRequest): Reply {
    if (desk.mode !== 'open') return fail(409, 'market_closed', 'The market is closed; orders open at 09:15.')
    if (!Number.isInteger(body?.qty) || body.qty < 1) return fail(400, 'bad_request', 'quantity must be a whole number of shares')
    const blocked = preview(desk, body).limits.find((l) => !l.pass)
    if (blocked) return fail(422, 'risk_blocked', blocked.reason ?? `${blocked.name} would be exceeded.`)
    const now = Date.now()
    const order: Order = {
      id: `O${++seq}`, accountId: desk.account.id, symbol: body.symbol, side: body.side, product: body.product, kind: body.kind, qty: body.qty,
      filledQty: 0, price: body.price, trigger: body.trigger, validity: body.validity, stop: body.stop, target: body.target, status: 'working', createdT: now, updatedT: now,
    }
    desk.orders.set(order.id, order)
    send(session, { type: 'order', order })
    if (body.kind === 'market') setTimeout(() => fill(session, desk, order), FILL_MS)
    return { status: 200, body: order }
  }

  function limitUsage(desk: Desk): LimitUsage[] {
    return limitsFor(desk, 0, false).map(({ id, name, limit, value, unit }) => ({
      id, name, limit, value, unit, state: value >= limit ? 'blocked' : value >= limit * 0.8 ? 'near' : 'ok',
    }))
  }

  /** Today's Morning Edge and alerts in this mode are the latest fixtures moved to today, so the chips can be seen. */
  function today<T extends EdgeDay | { items: Alert[] }>(value: T, now: number): T {
    const shift = Date.parse(`${istToday(now)}T00:00:00Z`) - Date.parse(`${LATEST_SESSION}T00:00:00Z`)
    if ('items' in value) return { ...value, items: value.items.map((a) => ({ ...a, t: a.t + shift })) }
    return { ...value, session: istToday(now) }
  }

  function route(method: string, url: URL, body: unknown, session: string, has: (feature: Feature) => boolean): Reply | undefined {
    const desk = desks.get(session)
    if (!desk) return undefined
    const m = desk.mode
    const path = url.pathname
    const route = `${method} ${path}`
    if (method === 'GET' && path.startsWith('/v0/candles/')) {
      const symbol = decodeURIComponent(path.slice('/v0/candles/'.length))
      const interval = (url.searchParams.get('interval') ?? '5m') as Interval
      // Paging back past today: the synthetic history starts here.
      const bars = url.searchParams.has('to') ? [] : market.bars(symbol, interval, m)
      return { status: 200, body: { symbol, interval, bars } }
    }
    if (method === 'GET' && path.startsWith('/v0/stats/')) {
      const q = market.quote(decodeURIComponent(path.slice('/v0/stats/'.length)), m)
      return { status: 200, body: { symbol: q.symbol, open: q.open, high: q.high, low: q.low, prevClose: q.prevClose, volume: q.volume } }
    }
    if (route === 'GET /v0/markets') return { status: 200, body: market.markets(UNIVERSE, INDICES, m) }
    if (method === 'GET' && path.startsWith('/v0/analyse/')) {
      // The analysis fixture made current: priced at the synthetic market's last price, five minutes ago.
      const symbol = decodeURIComponent(path.slice('/v0/analyse/'.length)).toUpperCase()
      const reply = mockAnalyse(symbol, Date.now(), !has('fullPredictions'))
      if (reply.status !== 200 || !('horizons' in reply.body)) return reply
      return { status: 200, body: { ...reply.body, asofT: Date.now() - 5 * MINUTE, price: market.quote(symbol, m).ltp } }
    }
    if (route === 'GET /v0/symbols') {
      const list = url.searchParams.get('list')
      const q = (url.searchParams.get('q') ?? '').toUpperCase()
      const symbols = list ? list.split(',').filter(Boolean) : UNIVERSE.filter((s) => q && s.startsWith(q))
      return { status: 200, body: { items: symbols.map((s) => info(s, m)), next: null } }
    }
    if (route === 'GET /v0/accounts') return { status: 200, body: { items: [desk.account], next: null } }
    if (route === 'POST /v0/orders/preview') return { status: 200, body: preview(desk, body as OrderRequest) }
    if (route === 'POST /v0/orders') return place(session, desk, body as OrderRequest)
    if (method === 'DELETE' && path.startsWith('/v0/orders/')) {
      const order = desk.orders.get(decodeURIComponent(path.slice('/v0/orders/'.length)))
      if (!order) return fail(404, 'not_found', 'No such order.')
      const cancelled: Order = { ...order, status: 'cancelled', updatedT: Date.now() }
      desk.orders.set(order.id, cancelled)
      send(session, { type: 'order', order: cancelled })
      return { status: 200, body: cancelled }
    }
    if (method === 'GET' && path.startsWith('/v0/orders/')) {
      const order = desk.orders.get(decodeURIComponent(path.slice('/v0/orders/'.length)))
      if (!order) return fail(404, 'not_found', 'No such order.')
      const events: OrderEvent[] = [{ t: order.createdT, kind: 'placed', qty: order.qty, filledQty: 0, price: order.price, trigger: order.trigger }]
      if (order.status === 'filled') events.push({ t: order.updatedT, kind: 'filled', qty: order.qty, filledQty: order.qty, fillQty: order.qty, fillPrice: order.avgFillPrice })
      if (order.status === 'cancelled') events.push({ t: order.updatedT, kind: 'cancelled', qty: order.qty, filledQty: order.filledQty })
      return { status: 200, body: { order, events } }
    }
    if (route === 'GET /v0/orders') return { status: 200, body: { items: [...desk.orders.values()].reverse(), next: null } }
    if (route === 'GET /v0/trades') {
      const symbol = url.searchParams.get('symbol')
      return { status: 200, body: { items: desk.trades.filter((t) => !symbol || t.symbol === symbol), next: null } }
    }
    if (route === 'GET /v0/portfolio') {
      return { status: 200, body: { accountId: desk.account.id, range: url.searchParams.get('range') ?? '1m', equity: [], nifty: [], allocation: [], limits: limitUsage(desk) } }
    }
    if (route === 'GET /v0/edge' && !url.searchParams.has('session')) return { status: 200, body: today(mockEdge(LATEST_SESSION, !has('fullPredictions')), Date.now()) }
    if (route === 'GET /v0/alerts' && !url.searchParams.has('session')) return { status: 200, body: gateAlerts(today(mockAlerts(LATEST_SESSION), Date.now()), has('liveAlerts'), Date.now()) }
    // Today's lists are the latest session's, so today's live score is too.
    if (route === 'GET /v0/edge/live' && url.searchParams.get('session') === istToday(Date.now())) {
      if (!has('fullPredictions')) return { status: 403, body: { code: 'plan_required', message: 'The live score is part of Pro.', feature: 'fullPredictions' } }
      const live = mockEdgeLive(LATEST_SESSION, Date.now())
      return { status: live.status, body: { ...live.body, session: istToday(Date.now()) } }
    }
    return undefined
  }

  /** Takes over a socket of a market sign-in; returns false for every other session. */
  function attach(ws: WebSocket, session: string): boolean {
    const m = mode(session)
    if (!m) return false
    const socket: Socket = { ws, session, topics: new Set() }
    sockets.add(socket)
    ws.on('close', () => sockets.delete(socket))
    ws.on('message', (data) => {
      let msg: { op?: string; topics?: string[]; t?: number }
      try {
        msg = JSON.parse(String(data))
      } catch {
        return
      }
      if (msg.op === 'ping') ws.send(JSON.stringify({ type: 'pong', t: msg.t, serverT: Date.now() }))
      if (msg.op === 'subscribe') msg.topics?.forEach((t) => socket.topics.add(t))
      if (msg.op === 'unsubscribe') msg.topics?.forEach((t) => socket.topics.delete(t))
      if (msg.op === 'snapshot' && msg.topics) {
        ws.send(JSON.stringify({ type: 'snapshot', topics: msg.topics, items: msg.topics.flatMap((t) => topicItems(t, socket, m)) }))
      }
    })
    return true
  }

  return {
    open(session: string, m: MarketMode) {
      desks.set(session, { mode: m, account: { ...DEMO_ACCOUNT }, orders: new Map(), positions: new Map(), trades: [] })
    },
    route,
    attach,
    forget: (session: string) => desks.delete(session),
  }
}

