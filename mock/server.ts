import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { ApiErrorBody, Disclaimer, DisclaimerAccept, DisclaimerAccepted, Me, PlanRequired } from '../src/data/contract.ts'
import { adminRoute, sharedLoginMatches } from './admin.ts'
import { agentRoute } from './agent.ts'
import { createCockpit } from './cockpit.ts'
import { createEventsReplay } from './events.ts'
import { Brain, scriptFor, stream, type Meter, type Script, type Streamed } from './live.ts'
import { gateAlerts, isSession, LATEST_SESSION, mockAlerts, mockAnalyse, mockEdge, mockEdgeHistory, mockEdgeHistoryYear, mockEdgeLive, mockTrackRecord } from './models.ts'
import { chargesQuote, createPlatform, publicPlans, type SpendAction } from './platform.ts'
import { researchRoute } from './research.ts'
import { strategyRoute } from './strategies.ts'
import { attachStream, tradingRoute } from './trading.ts'
import { tradesRoute } from './trades.ts'

const PORT = Number(process.env.MOCK_PORT ?? 7400)
const DEMO_USER: Me = { id: 'demo', email: 'demo@polarbear.local', name: 'Demo User', engineVersion: 'mock' }
// Signs in with `/v0/auth/dev?user=guest`, so tests and screens can see the platform as someone who does not own it.
const GUEST_USER: Me = { id: 'guest', email: 'guest@polarbear.local', name: 'Guest User', engineVersion: 'mock' }
// Signs in with `/v0/auth/dev?user=new`: someone on their first sign-in, who has not been through onboarding.
const NEW_USER: Me = { id: 'new', email: 'new@polarbear.local', name: 'New User', engineVersion: 'mock' }
const DEV_USERS = new Map([['guest', GUEST_USER], ['new', NEW_USER]])

/** `/v0/auth/dev?guest=1` makes a new guest each time, as the engine does with PB_DEV_GUESTS. */
function newGuest(): Me {
  const id = randomBytes(4).toString('hex')
  return { id: `guest-${id}`, email: `guest-${id}@guest.polarbear`, name: 'Guest', engineVersion: 'mock' }
}
// The wording in the engine's config/disclaimer.toml.
const DISCLAIMER: Omit<Disclaimer, 'acceptedToday'> = JSON.parse(readFileSync(new URL('./fixtures/disclaimer.json', import.meta.url), 'utf8'))
const MODEL_ROUTES = new Set(['GET /v0/edge', 'GET /v0/edge/live', 'GET /v0/alerts', 'GET /v0/track-record'])
// The routes that spend credits, and what each is (design section 10).
const SPENDING: Record<string, SpendAction> = {
  'POST /v0/ask': 'ask',
  'POST /v0/strategies/draft': 'draft',
  'POST /v0/strategies/backtest': 'backtest',
  'POST /v0/trades/analyse': 'tradeCheck',
}
const BRAIN_STATES = new Set(['asleep', 'ready', 'unavailable'])

function readCookies(req: IncomingMessage): Map<string, string> {
  const pairs = (req.headers.cookie ?? '').split(/;\s*/).filter(Boolean)
  return new Map(pairs.map((pair) => {
    const eq = pair.indexOf('=')
    return [pair.slice(0, eq), pair.slice(eq + 1)]
  }))
}

function send(res: ServerResponse, status: number, body?: unknown): void {
  if (body === undefined) {
    res.writeHead(status).end()
    return
  }
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
}

function fail(res: ServerResponse, status: number, code: string, message: string): void {
  send(res, status, { code, message } satisfies ApiErrorBody)
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text) return undefined
  if (req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(text))
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { Location: location }).end()
}

export function createMockServer(): Server {
  const sessions = new Map<string, Me>()
  // Kept per sign-in rather than per user and day, so each test's fresh sign-in sees the board and parallel tests never share one.
  const accepted = new Set<string>()
  const platform = createPlatform()
  const cockpit = createCockpit()
  // Per sign-in, so a test can put its own research engine to sleep without waking anyone else's.
  const brains = new Map<string, Brain>()
  // Questions paused for credits, kept by their resume id like core keeps them for 24 hours.
  const paused = new Map<string, { session: string; action: 'ask' | 'draft'; route: string; rest: Script; spent: number }>()
  // The engine runs one paid answer per person at a time, a question, draft, backtest or Trade review, resumes included (D-57).
  const thinking = new Set<string>()
  const PAID_ROUTES = new Set([...Object.keys(SPENDING), 'POST /v0/ask/resume', 'POST /v0/strategies/draft/resume'])
  const oneAtATime = (session: string, run: Promise<void>) => {
    thinking.add(session)
    return run.finally(() => thinking.delete(session))
  }

  function meterFor(session: string, action: 'ask' | 'draft', route: string): Meter {
    return {
      budget: platform.balance(session),
      charge: (spent) => platform.spend(session, action, spent),
      pause: (rest, spent) => {
        const id = randomBytes(12).toString('hex')
        paused.set(id, { session, action, route, rest, spent })
        return id
      },
    }
  }
  // Sign-ins made with `public=1` see the agents as with the engine's PB_AGENT_PUBLIC, so parallel tests never share the flag.
  const shared = new Set<string>()
  const eventsRoute = createEventsReplay()

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://mock')
    const route = `${req.method} ${url.pathname}`
    const cookies = readCookies(req)
    const sessionId = cookies.get('pb_session') ?? ''

    const body = await readBody(req)
    if (route === 'GET /v0/public/charges') {
      const quote = chargesQuote(url.searchParams)
      return send(res, quote.status, quote.body)
    }
    if (route === 'GET /v0/public/plans') return send(res, 200, publicPlans())
    if (route === 'GET /v0/public/edge-history') return send(res, 200, mockEdgeHistory())
    const signedIn = sessions.has(sessionId)
    if (route.startsWith('GET /v0/edge/history/')) {
      if (!signedIn) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      const reply = mockEdgeHistoryYear(decodeURIComponent(url.pathname.slice('/v0/edge/history/'.length)), !platform.has(sessionId, 'fullPredictions'))
      return send(res, reply.status, reply.body)
    }
    if (!signedIn && /^\w+ \/v0\/(billing|me\/(profile|phone|memory|email-prefs))/.test(route)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
    const platformReply = signedIn ? platform.route(route, url, body, sessionId) : undefined
    if (platformReply) return send(res, platformReply.status, platformReply.body)
    const adminReply = adminRoute(route, sessions.get(sessionId) === DEMO_USER, Date.now(), body, url.searchParams)
    if (adminReply) return send(res, adminReply.status, adminReply.body)

    const streamed = (req.headers.accept ?? '').includes('application/x-ndjson') && Object.hasOwn(SPENDING, route)
    const brain = brains.get(sessionId)
    if (signedIn && brain && route === 'GET /v0/brain/status') return send(res, 200, brain.status())
    if (signedIn && brain && route === 'POST /v0/brain/wake') return send(res, 202, brain.wake())

    if (signedIn && PAID_ROUTES.has(route) && thinking.has(sessionId)) {
      const busy = { code: 'conflict', message: 'another answer of yours is running; it will finish first' }
      if (!streamed) return send(res, 409, busy)
      return stream(res, [{ pause: 0, line: { type: 'error', status: 409, code: busy.code, error: busy.message } }])
    }

    if (signedIn && Object.hasOwn(SPENDING, route)) {
      const refused = platform.admit(sessionId, SPENDING[route], (body as { thinking?: unknown } | undefined)?.thinking)
      if (refused) {
        if (!streamed) return send(res, refused.status, refused.body)
        const { message, ...rest } = refused.body
        return stream(res, [{ pause: 0.5, line: { type: 'error', status: refused.status, ...rest, error: message } }])
      }
    }

    if (signedIn && route === 'PUT /v0/watchlists') {
      const refused = platform.checkWatchlists(sessionId, body)
      if (refused) return send(res, refused.status, refused.body)
    }

    if (signedIn && (route === 'POST /v0/ask/resume' || route === 'POST /v0/strategies/draft/resume')) {
      const saved = paused.get(String((body as { resume?: unknown } | undefined)?.resume ?? ''))
      if (!saved || saved.session !== sessionId) return fail(res, 404, 'not_found', 'this answer is no longer kept to resume')
      if (platform.balance(sessionId) < 1) return fail(res, 402, 'payment_required', 'You are out of credits.')
      paused.delete(String((body as { resume: string }).resume))
      return oneAtATime(sessionId, stream(res, saved.rest, meterFor(sessionId, saved.action, saved.route), saved.spent))
    }

    const marketReply = signedIn ? cockpit.route(req.method ?? 'GET', url, body, sessionId, (feature) => platform.has(sessionId, feature)) : undefined
    if (marketReply) return send(res, marketReply.status, marketReply.body)

    // D-63: the owner, a plan with liveAgents, or with `public=1` anyone, as the engine's PB_AGENT_PUBLIC in development.
    const owner = sessions.get(sessionId) === DEMO_USER
    const watches = owner || shared.has(sessionId) || platform.has(sessionId, 'liveAgents')
    const routed = tradingRoute(req.method ?? 'GET', url, body) ?? strategyRoute(route, body) ?? researchRoute(route, body) ?? agentRoute(route, url.searchParams, body, owner, watches) ?? eventsRoute(route, url.searchParams, sessionId, watches) ?? tradesRoute(route, body, platform.has(sessionId, 'fullTradeCheck'))
    if (routed) {
      if (!signedIn) {
        if (streamed) return stream(res, [{ pause: 0, line: { type: 'error', status: 401, code: 'unauthenticated', error: 'Sign in required.' } }])
        return fail(res, 401, 'unauthenticated', 'Sign in required.')
      }
      const action = Object.hasOwn(SPENDING, route) ? SPENDING[route] : undefined
      const script = action ? scriptFor(route as Streamed, routed, body, brain) : []
      const byEffort = action === 'ask' || action === 'draft'
      if (!streamed) {
        if (routed.status !== 200 || !action) return send(res, routed.status, routed.body)
        // Not streamed, a question runs to the end and is charged what it spent, at most the balance.
        const spent = byEffort ? script.reduce((sum, { line }) => sum + (line.type === 'spend' ? (line.credits as number) : 0), 0) : undefined
        platform.spend(sessionId, action, spent)
        return send(res, 200, byEffort ? { ...(routed.body as object), spent } : routed.body)
      }
      // Credits go only as the result or a pause goes out, exactly what was spent (design section 9, contract section 10).
      if (!byEffort) return oneAtATime(sessionId, stream(res, script, undefined, 0).then(() => void (routed.status === 200 && action && platform.spend(sessionId, action))))
      return oneAtATime(sessionId, stream(res, script, meterFor(sessionId, action, route)))
    }

    if (MODEL_ROUTES.has(route) || route.startsWith('GET /v0/analyse/')) {
      if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      const session = url.searchParams.get('session') ?? LATEST_SESSION
      if (!isSession(session)) return fail(res, 400, 'bad_request', 'session must be a date like 2026-10-30')
      const full = platform.has(sessionId, 'fullPredictions')
      if (route === 'GET /v0/edge') return send(res, 200, mockEdge(session, !full))
      if (route === 'GET /v0/edge/live') {
        if (!full) return send(res, 403, { code: 'plan_required', message: 'The live score is part of Pro.', feature: 'fullPredictions' } satisfies PlanRequired)
        const live = mockEdgeLive(session, Date.now())
        return send(res, live.status, live.body)
      }
      if (route === 'GET /v0/alerts') return send(res, 200, gateAlerts(mockAlerts(session), platform.has(sessionId, 'liveAlerts'), Date.now()))
      if (route === 'GET /v0/track-record') return send(res, 200, mockTrackRecord())
      const symbol = decodeURIComponent(url.pathname.slice('/v0/analyse/'.length)).toUpperCase()
      const reply = mockAnalyse(symbol, Date.now(), !full)
      return send(res, reply.status, reply.body)
    }

    switch (route) {
      // The mock allowlist is empty: Google accounts are never invited, use demo sign-in.
      case 'GET /v0/auth/google/start':
        return redirect(res, '/signin?error=not_invited')

      case 'GET /v0/auth/dev': {
        const id = randomBytes(32).toString('hex')
        const params = url.searchParams
        const user = params.get('guest') === '1' ? newGuest() : DEV_USERS.get(params.get('user') ?? '') ?? DEMO_USER
        sessions.set(id, user)
        // Test and screenshot hooks: a starting balance, a Pro plan, a market to watch, a sleeping research engine.
        const credits = Number(params.get('credits') ?? NaN)
        // The demo user owns the platform and is on Pro; everyone else starts free.
        const plan = params.get('plan') ?? (user === DEMO_USER ? 'pro' : 'free')
        platform.signIn(id, { fresh: user === NEW_USER, credits: Number.isInteger(credits) ? credits : undefined, pro: plan === 'pro', sms: params.get('sms') === '1', payments: params.get('payments') === '1', halted: params.get('halted') === '1' })
        const market = params.get('market')
        if (market === 'open' || market === 'closed') cockpit.open(id, market)
        const brainState = params.get('brain') ?? 'ready'
        brains.set(id, new Brain(BRAIN_STATES.has(brainState) ? (brainState as 'asleep' | 'ready' | 'unavailable') : 'ready'))
        if (params.get('public') === '1') shared.add(id)
        res.setHeader('Set-Cookie', [
          `pb_session=${id}; Path=/; HttpOnly; SameSite=Lax`,
          `pb_csrf=${randomBytes(32).toString('hex')}; Path=/; SameSite=Lax`,
        ])
        return redirect(res, '/')
      }

      // The shared login signs in as the demo user, who owns the platform and set it.
      case 'POST /v0/auth/password':
        return redirect(res, sharedLoginMatches(body) ? '/v0/auth/dev' : '/signin?error=wrong_login')

      case 'GET /v0/me': {
        const user = sessions.get(sessionId)
        return user ? send(res, 200, user) : fail(res, 401, 'unauthenticated', 'Sign in required.')
      }

      case 'GET /v0/disclaimer':
        if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
        return send(res, 200, { ...DISCLAIMER, acceptedToday: accepted.has(sessionId) } satisfies Disclaimer)

      case 'POST /v0/disclaimer/accept':
        if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
        if ((body as Partial<DisclaimerAccept> | undefined)?.version !== DISCLAIMER.version) return fail(res, 409, 'conflict', 'the disclaimer changed; read it again')
        accepted.add(sessionId)
        return send(res, 200, { acceptedToday: true } satisfies DisclaimerAccepted)

      case 'DELETE /v0/auth/session': {
        const csrf = cookies.get('pb_csrf')
        if (!csrf || req.headers['x-pb-csrf'] !== csrf) return fail(res, 403, 'csrf', 'Missing or wrong CSRF header.')
        sessions.delete(sessionId)
        accepted.delete(sessionId)
        platform.forget(sessionId)
        cockpit.forget(sessionId)
        brains.delete(sessionId)
        shared.delete(sessionId)
        res.setHeader('Set-Cookie', ['pb_session=; Path=/; Max-Age=0', 'pb_csrf=; Path=/; Max-Age=0'])
        return send(res, 204)
      }

      default:
        return fail(res, 404, 'not_found', `No mock route for ${route}.`)
    }
  })
  attachStream(server, (req) => sessions.has(readCookies(req).get('pb_session') ?? ''), (ws, req) => cockpit.attach(ws, readCookies(req).get('pb_session') ?? ''))
  return server
}

if (import.meta.main) {
  createMockServer().listen(PORT, '127.0.0.1', () => console.log(`mock engine on http://127.0.0.1:${PORT}`))
}
