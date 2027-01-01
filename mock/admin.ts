import { readFileSync } from 'node:fs'
import type { AdminAccess, AdminAnalytics, AdminUser, AdminUserDetail, ApiErrorBody, DeskBacktest, DeskCall, DeskContracts, LiveStatus, LiveStop, LiveTestOrder, SharedLogin } from '../src/data/contract.ts'

// The owner's analytics as the engine serves them to PB_ADMIN_EMAILS; the demo user is the mock's admin.
type Reply = { status: number; body?: AdminAccess | AdminAnalytics | AdminUserDetail | DeskContracts | DeskCall | DeskBacktest | LiveStatus | LiveTestOrder | LiveStop | SharedLogin | { url: string } | ApiErrorBody }

// The call desk's answers as core gave them for NIFTY 17 Nov 2026 25400 CE on its expiry day, and its test of the scripts.
const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const DESK_CONTRACTS = fixture<DeskContracts>('desk-contracts.json')
const DESK_CALLS = fixture<Record<string, DeskCall>>('desk-calls.json')
const DESK_BACKTEST = fixture<DeskBacktest>('desk-backtest.json')

const DAY_MS = 86_400_000
const NOT_FOUND: Reply = { status: 404, body: { code: 'not_found', message: 'no such endpoint' } }
const NO_USER: Reply = { status: 404, body: { code: 'not_found', message: 'no such user' } }
const PRO_CREDITS = 1_000

// What the admin gave in this mock run; the users are otherwise rebuilt from the clock on every request.
const changed = new Map<string, Partial<AdminUser>>()

function users(now: number): AdminUser[] {
  const person = (id: string, name: string, email: string, daysAgo: number, more: Partial<AdminUser> = {}): AdminUser => ({
    id,
    name,
    email,
    joinedT: now - daysAgo * DAY_MS,
    lastSignInT: now - Math.max(daysAgo - 1, 0) * DAY_MS - 3_600_000,
    planGift: false,
    balance: 30,
    phoneVerified: false,
    team: false,
    paperOrders: 0,
    paperTrades: 0,
    tradeChecks: 0,
    creditsUsed: 0,
    paidPaise: 0,
    ...more,
    ...changed.get(id),
  })
  return [
    person('u-priya', 'Priya Raman', 'priya.raman@example.in', 0, { paperOrders: 6, paperTrades: 4, paperPnl: -18_250, tradeChecks: 1 }),
    person('u-arjun', 'Arjun Mehta', 'arjun.mehta@example.in', 3, {
      plan: 'pro_monthly',
      planStatus: 'active',
      planEndsT: now + 27 * DAY_MS,
      phoneVerified: true,
      paperOrders: 41,
      paperTrades: 36,
      paperPnl: 412_500,
      tradeChecks: 4,
      creditsUsed: 220,
      balance: 780,
      paidPaise: 89_900,
    }),
    person('u-kavya', 'Kavya Iyer', 'kavya.iyer@example.in', 9, { phoneVerified: true, paperOrders: 2, paperTrades: 1, creditsUsed: 15 }),
    person('demo', 'Demo User', 'demo@polarbear.local', 40, { team: true, paperOrders: 312, paperTrades: 290, paperPnl: 1_250_000, creditsUsed: 900, balance: 1_000 }),
  ]
}

function analytics(now: number): AdminAnalytics {
  return {
    t: now,
    signups: { today: 1, week: 2, month: 3, total: 3 },
    signIns: { today: 2, week: 7, month: 11, total: 14 },
    paperOrders: { today: 6, week: 47, month: 49, total: 49 },
    tradeChecks: { today: 1, week: 5, month: 5, total: 5 },
    revenuePaise: { today: 0, week: 89_900, month: 89_900, total: 89_900 },
    paying: 1,
    funnel: [
      { step: 'Signed up', users: 3 },
      { step: 'Accepted the disclaimer', users: 3 },
      { step: 'Placed a paper order', users: 3 },
      { step: 'Used Trade review, Research or Strategy', users: 3 },
      { step: 'Paid', users: 1 },
    ],
    users: users(now),
    payments: [
      { email: 'arjun.mehta@example.in', item: 'pro_monthly', amountPaise: 89_900, createdT: now - 3 * DAY_MS, paidT: now - 3 * DAY_MS },
      { email: 'kavya.iyer@example.in', item: 'pack_60', amountPaise: 9_900, createdT: now - 2 * DAY_MS },
    ],
  }
}

function detail(user: AdminUser, now: number): AdminUserDetail {
  return {
    user,
    accounts: [{ name: 'Main', profile: 'balanced', startingCapital: 100_000_000, equity: user.paperPnl === undefined ? undefined : 100_000_000 + user.paperPnl, createdT: user.joinedT }],
    orders: user.paperOrders
      ? [
          { account: 'Main', symbol: 'RELIANCE', side: 'buy', product: 'intraday', kind: 'market', qty: 10, filledQty: 10, avgFillPrice: 293_450, status: 'filled', createdT: now - 2 * 3_600_000 },
          { account: 'Main', symbol: 'TCS', side: 'sell', product: 'delivery', kind: 'limit', qty: 5, filledQty: 0, status: 'working', createdT: now - 3_600_000 },
        ]
      : [],
    uses: user.creditsUsed ? [{ what: 'Research Desk question', count: 12, credits: user.creditsUsed }] : [],
    tradeChecks: Array.from({ length: user.tradeChecks }, (_, i) => now - (i + 1) * 5 * 3_600_000),
    payments: user.paidPaise ? [{ email: user.email, item: 'pro_monthly', amountPaise: user.paidPaise, createdT: now - 3 * DAY_MS, paidT: now - 3 * DAY_MS }] : [],
  }
}

/** The reply for an analytics route, or undefined when the route is not one; a non-admin is told it does not exist. */
/** The demo owner's shared login, kept for the rest of the mock run as the engine keeps it. */
let sharedLogin: { id: string; password: string } | null = null

export function sharedLoginMatches(form: unknown): boolean {
  const sent = (form ?? {}) as { id?: unknown; password?: unknown }
  return sharedLogin !== null && String(sent.id).trim().toLowerCase() === sharedLogin.id && sent.password === sharedLogin.password
}

function sharedLoginRoute(route: string, body: unknown): Reply {
  if (route === 'DELETE /v0/admin/shared-login') {
    sharedLogin = null
    return { status: 204 }
  }
  if (route === 'PUT /v0/admin/shared-login') {
    const sent = (body ?? {}) as { id?: unknown; password?: unknown }
    const id = String(sent.id ?? '').trim().toLowerCase()
    const password = String(sent.password ?? '')
    if (!/^[a-z0-9._-]{3,32}$/.test(id)) return { status: 400, body: { code: 'bad_request', message: 'the ID is 3 to 32 letters, digits, dots, dashes or underscores' } }
    if (password.length < 12 || password.length > 128) return { status: 400, body: { code: 'bad_request', message: 'the password is 12 to 128 characters' } }
    sharedLogin = { id, password }
  }
  return { status: 200, body: { id: sharedLogin?.id ?? null } satisfies SharedLogin }
}

export function adminRoute(route: string, admin: boolean, now = Date.now(), body?: unknown, query?: URLSearchParams): Reply | undefined {
  if (route === 'GET /v0/admin/access') return { status: 200, body: { analytics: admin, desk: admin } }
  if (/^(GET|PUT|DELETE) \/v0\/admin\/shared-login$/.test(route)) return admin ? sharedLoginRoute(route, body) : NOT_FOUND
  if (route.startsWith('POST /v0/desk/')) return admin ? deskRoute(route, body) : NOT_FOUND
  if (route.startsWith('GET /v0/admin/live') || route.startsWith('POST /v0/admin/live/')) return admin ? liveRoute(route, now, query?.get('broker') === 'zerodha') : NOT_FOUND
  const manage = /^POST \/v0\/admin\/users\/([^/]+)\/(plan|credits)$/.exec(route)
  if (manage) return admin ? manageRoute(decodeURIComponent(manage[1]), manage[2], body, now) : NOT_FOUND
  const prefix = 'GET /v0/admin/analytics'
  if (!route.startsWith(prefix)) return undefined
  if (!admin) return NOT_FOUND
  if (route === prefix) return { status: 200, body: analytics(now) }
  const id = decodeURIComponent(route.slice(`${prefix}/users/`.length))
  const user = users(now).find((u) => u.id === id)
  return user ? { status: 200, body: detail(user, now) } : NO_USER
}

/** The engine's gift of a plan or credits, kept for the rest of the mock run. */
function manageRoute(id: string, what: string, body: unknown, now: number): Reply {
  const user = users(now).find((u) => u.id === id)
  if (!user) return NO_USER
  const asked = (body ?? {}) as { plan?: unknown; days?: unknown; credits?: unknown }
  const bad = (message: string): Reply => ({ status: 400, body: { code: 'bad_request', message } })
  const give = (more: Partial<AdminUser>) => changed.set(id, { ...changed.get(id), ...more })
  if (what === 'credits') {
    const credits = Number(asked.credits)
    if (!Number.isInteger(credits) || credits < 1 || credits > 10_000) return bad('Give 1 to 10,000 credits at a time.')
    give({ balance: user.balance + credits })
  } else if (asked.plan === 'free') {
    if (user.planGift && user.planStatus === 'active') give({ planStatus: 'cancelled', planEndsT: now, balance: Math.max(user.balance - PRO_CREDITS, 0) })
  } else {
    const days = Number(asked.days)
    if (asked.plan !== 'pro_monthly' || !Number.isInteger(days) || days < 1 || days > 366) return bad('Give the plan for 1 to 366 days.')
    give({ plan: 'pro_monthly', planStatus: 'active', planGift: true, planEndsT: now + days * DAY_MS, balance: user.balance + PRO_CREDITS })
  }
  const next = users(now).find((u) => u.id === id)
  return next ? { status: 200, body: detail(next, now) } : NO_USER
}

function deskRoute(route: string, body: unknown): Reply {
  const asked = (body ?? {}) as { token?: unknown; script?: unknown; entry?: unknown; stop?: unknown }
  if (route === 'POST /v0/desk/contracts') return { status: 200, body: DESK_CONTRACTS }
  if (route === 'POST /v0/desk/backtest') return { status: 200, body: DESK_BACKTEST }
  if (route === 'POST /v0/desk/analyse') {
    const call = DESK_CALLS[String(asked.script ?? 'orb')]
    if (asked.token !== call?.contract.token) return { status: 422, body: { code: 'bad_request', message: 'pick a contract from the list' } }
    // The fixture is the call with entry 60.55 and stop 49; any other own entry has no fixture.
    if (asked.script === 'manual' && (asked.entry !== call.plan?.entry || asked.stop !== call.plan?.stop)) return { status: 422, body: { code: 'bad_request', message: 'the mock knows only entry 60.55, stop 49' } }
    return { status: 200, body: call }
  }
  return NOT_FOUND
}

// The owner's Fyers account as core reports it, in shadow mode on a Rs 10,450 balance copying the Rs 10,000 agent. The
// real Connect opens Fyers' login page; here it comes straight back as connected.
const fyersLive = { connected: false, stopped: false, zerodha: false, zerodhaStopped: false }

function liveStatus(now: number): LiveStatus {
  const day = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10)
  const orders = [
    { symbol: 'NSE:SBIN-EQ', side: 'buy' as const, qty: 6, limit: 812.4, tag: `PBME${day.slice(2).replaceAll('-', '')}001`, ok: true, id: 'F1' },
    { symbol: 'NSE:ITC-EQ', side: 'sell' as const, qty: 12, limit: 401.05, tag: `PBME${day.slice(2).replaceAll('-', '')}002`, ok: true, id: 'F2' },
  ]
  return {
    day,
    mode: 'shadow',
    lossStop: 0.03,
    configured: true,
    connected: fyersLive.connected,
    connectedUntil: fyersLive.connected ? `${day}T06:30:00` : null,
    stopRequested: fyersLive.stopped,
    journal: [
      { t: `${day}T09:03:01`, kind: 'opened', mode: 'shadow' },
      { t: `${day}T09:06:40`, kind: 'chose', mode: 'shadow', name: 'Agent ₹10,000' },
    ],
    today: {
      day, mode: 'shadow', reason: null, balance: 10_450.5, tier: 'inr-10000', tier_name: 'Agent ₹10,000', tier_capital: 10_000, scale: 0.909,
      orders, skipped: [], swept: true, stopped: fyersLive.stopped ? 'Stopped from the admin page.' : null, pnl: -42.5, squared_off: false,
      updated: `${day}T10:00:00`,
    }, // prettier-ignore
    fyers: fyersLive.connected
      ? {
          balance: 10_450.5,
          positions: [{ symbol: 'NSE:SBIN-EQ', netQty: 6, netAvg: 810.1, ltp: 805.2, pl: -29.4 }],
          overall: { pl_total: -42.5, count_open: 1 },
          orders: [
            { id: 'F1', symbol: 'NSE:SBIN-EQ', side: 1, qty: 6, filledQty: 6, limitPrice: 812.4, tradedPrice: 810.1, status: 2 },
            { id: 'F2', symbol: 'NSE:ITC-EQ', side: -1, qty: 12, filledQty: 0, limitPrice: 401.05, tradedPrice: 0, status: 1, message: 'Cancelled after the auction' },
          ],
        }
      : null,
    ...(fyersLive.connected ? {} : { fyersError: 'Fyers is not connected today.' }),
    zerodha: {
      configured: true,
      connected: fyersLive.zerodha,
      connectedUntil: fyersLive.zerodha ? `${day}T06:00:00` : null,
      stopRequested: fyersLive.zerodhaStopped,
      journal: [],
      today: null,
      fyers: fyersLive.zerodha ? { balance: 13_200, positions: [], overall: { pl_total: 0, count_open: 0 }, orders: [] } : null,
      ...(fyersLive.zerodha ? {} : { fyersError: 'Zerodha is not connected today.' }),
    },
  }
}

function liveRoute(route: string, now: number, zerodha: boolean): Reply {
  if (route === 'GET /v0/admin/live') return { status: 200, body: liveStatus(now) }
  if (route === 'POST /v0/admin/live/connect' && zerodha) {
    fyersLive.zerodha = true
    return { status: 200, body: { url: '/fyers?connected=zerodha' } }
  }
  if (route === 'POST /v0/admin/live/connect') {
    fyersLive.connected = true
    return { status: 200, body: { url: '/fyers?connected=1' } }
  }
  if (route === 'POST /v0/admin/live/test-order') {
    if (!fyersLive.connected) return { status: 422, body: { code: 'conflict', message: 'Fyers is not connected today.' } }
    return {
      status: 200,
      body: {
        order: { symbol: 'NSE:SBIN-EQ', qty: 1, limitPrice: 771.6 },
        lastPrice: 812.2,
        placed: { s: 'ok', code: 1101, message: 'Order submitted successfully', id: 'T1' },
        cancelled: { s: 'ok', code: 1103, message: 'Successfully cancelled order' },
      },
    }
  }
  if (route === 'POST /v0/admin/live/stop') {
    if (zerodha) fyersLive.zerodhaStopped = true
    else fyersLive.stopped = true
    return { status: 200, body: { stopped: true, broker: zerodha ? 'zerodha' : 'fyers' } }
  }
  return NOT_FOUND
}
