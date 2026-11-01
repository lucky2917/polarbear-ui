import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { ApiErrorBody, Disclaimer, DisclaimerAccept, DisclaimerAccepted, Me } from '../src/data/contract.ts'
import { agentRoute } from './agent.ts'
import { isSession, LATEST_SESSION, mockAlerts, mockAnalyse, mockEdge, mockEdgeLive, mockTrackRecord } from './models.ts'
import { chargesQuote, createPlatform, publicPlans } from './platform.ts'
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
  // Sign-ins made with `public=1` see the agents as with the engine's PB_AGENT_PUBLIC, so parallel tests never share the flag.
  const shared = new Set<string>()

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
    const signedIn = sessions.has(sessionId)
    if (!signedIn && /^\w+ \/v0\/(billing|me\/profile)/.test(route)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
    const platformReply = signedIn ? platform.route(route, url, body, sessionId) : undefined
    if (platformReply) return send(res, platformReply.status, platformReply.body)

    // The demo user owns the platform on Pro; everyone else is on the free plan.
    const owner = sessions.get(sessionId) === DEMO_USER
    const routed = tradingRoute(req.method ?? 'GET', url, body) ?? strategyRoute(route, body) ?? researchRoute(route, body) ?? agentRoute(route, url.searchParams, body, owner, shared.has(sessionId)) ?? tradesRoute(route, body)
    if (routed) {
      if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      return send(res, routed.status, routed.body)
    }

    if (MODEL_ROUTES.has(route) || route.startsWith('GET /v0/analyse/')) {
      if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      const session = url.searchParams.get('session') ?? LATEST_SESSION
      if (!isSession(session)) return fail(res, 400, 'bad_request', 'session must be a date like 2026-10-30')
      if (route === 'GET /v0/edge') return send(res, 200, mockEdge(session, !owner))
      if (route === 'GET /v0/edge/live') {
        const live = mockEdgeLive(session, Date.now(), !owner)
        return send(res, live.status, live.body)
      }
      if (route === 'GET /v0/alerts') return send(res, 200, mockAlerts(session))
      if (route === 'GET /v0/track-record') return send(res, 200, mockTrackRecord())
      const symbol = decodeURIComponent(url.pathname.slice('/v0/analyse/'.length)).toUpperCase()
      const reply = mockAnalyse(symbol, Date.now())
      return send(res, reply.status, reply.body)
    }

    switch (route) {
      // The mock allowlist is empty: Google accounts are never invited, use demo sign-in.
      case 'GET /v0/auth/google/start':
        return redirect(res, '/signin?error=not_invited')

      case 'GET /v0/auth/dev': {
        const id = randomBytes(32).toString('hex')
        const query = url.searchParams
        const user = query.get('guest') === '1' ? newGuest() : DEV_USERS.get(query.get('user') ?? '') ?? DEMO_USER
        sessions.set(id, user)
        platform.signIn(id, user === NEW_USER, user === DEMO_USER)
        if (query.get('public') === '1') shared.add(id)
        res.setHeader('Set-Cookie', [
          `pb_session=${id}; Path=/; HttpOnly; SameSite=Lax`,
          `pb_csrf=${randomBytes(32).toString('hex')}; Path=/; SameSite=Lax`,
        ])
        return redirect(res, '/')
      }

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
        shared.delete(sessionId)
        res.setHeader('Set-Cookie', ['pb_session=; Path=/; Max-Age=0', 'pb_csrf=; Path=/; Max-Age=0'])
        return send(res, 204)
      }

      default:
        return fail(res, 404, 'not_found', `No mock route for ${route}.`)
    }
  })
  attachStream(server, (req) => sessions.has(readCookies(req).get('pb_session') ?? ''))
  return server
}

if (import.meta.main) {
  createMockServer().listen(PORT, '127.0.0.1', () => console.log(`mock engine on http://127.0.0.1:${PORT}`))
}
