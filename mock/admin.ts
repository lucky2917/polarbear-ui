import { readFileSync } from 'node:fs'
import type { AdminAccess, AdminAnalytics, AdminUser, AdminUserDetail, ApiErrorBody, DeskBacktest, DeskCall, DeskContracts } from '../src/data/contract.ts'

// The owner's analytics as the engine serves them to PB_ADMIN_EMAILS; the demo user is the mock's admin.
type Reply = { status: number; body: AdminAccess | AdminAnalytics | AdminUserDetail | DeskContracts | DeskCall | DeskBacktest | ApiErrorBody }

// The call desk's answers as core gave them for NIFTY 17 Nov 2026 25400 CE on its expiry day, and its test of the scripts.
const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const DESK_CONTRACTS = fixture<DeskContracts>('desk-contracts.json')
const DESK_CALLS = fixture<Record<string, DeskCall>>('desk-calls.json')
const DESK_BACKTEST = fixture<DeskBacktest>('desk-backtest.json')

const DAY_MS = 86_400_000
const NOT_FOUND: Reply = { status: 404, body: { code: 'not_found', message: 'no such endpoint' } }

function users(now: number): AdminUser[] {
  const person = (id: string, name: string, email: string, daysAgo: number, more: Partial<AdminUser> = {}): AdminUser => ({
    id,
    name,
    email,
    joinedT: now - daysAgo * DAY_MS,
    lastSignInT: now - Math.max(daysAgo - 1, 0) * DAY_MS - 3_600_000,
    phoneVerified: false,
    team: false,
    paperOrders: 0,
    paperTrades: 0,
    tradeChecks: 0,
    creditsUsed: 0,
    paidPaise: 0,
    ...more,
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
      paidPaise: 89_900,
    }),
    person('u-kavya', 'Kavya Iyer', 'kavya.iyer@example.in', 9, { phoneVerified: true, paperOrders: 2, paperTrades: 1, creditsUsed: 15 }),
    person('demo', 'Demo User', 'demo@polarbear.local', 40, { team: true, paperOrders: 312, paperTrades: 290, paperPnl: 1_250_000, creditsUsed: 900 }),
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
      { step: 'Used Trade check, Research or Strategy', users: 3 },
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
export function adminRoute(route: string, admin: boolean, now = Date.now(), body?: unknown): Reply | undefined {
  if (route === 'GET /v0/admin/access') return { status: 200, body: { analytics: admin, desk: admin } }
  if (route.startsWith('POST /v0/desk/')) return admin ? deskRoute(route, body) : NOT_FOUND
  const prefix = 'GET /v0/admin/analytics'
  if (!route.startsWith(prefix)) return undefined
  if (!admin) return NOT_FOUND
  if (route === prefix) return { status: 200, body: analytics(now) }
  const id = decodeURIComponent(route.slice(`${prefix}/users/`.length))
  const user = users(now).find((u) => u.id === id)
  return user ? { status: 200, body: detail(user, now) } : { status: 404, body: { code: 'not_found', message: 'no such user' } }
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
