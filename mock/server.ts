import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { ApiErrorBody, Me } from '../src/data/contract.ts'
import { LATEST_SESSION, mockAlerts, mockAnalyse, mockEdge, mockTrackRecord } from './models.ts'
import { researchRoute } from './research.ts'
import { strategyRoute } from './strategies.ts'
import { attachStream, tradingRoute } from './trading.ts'

const PORT = 7400
const DEMO_USER: Me = { id: 'demo', email: 'demo@polarbear.local', name: 'Demo User', engineVersion: 'mock' }
const MODEL_ROUTES = new Set(['GET /v0/edge', 'GET /v0/alerts', 'GET /v0/track-record'])

// Like the engine: a real calendar date, so 2026-02-30 is refused.
function isSession(value: string): boolean {
  const t = Date.parse(`${value}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(t) && new Date(t).toISOString().startsWith(value)
}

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

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://mock')
    const route = `${req.method} ${url.pathname}`
    const cookies = readCookies(req)
    const sessionId = cookies.get('pb_session') ?? ''

    const body = await readBody(req)
    const routed = tradingRoute(req.method ?? 'GET', url, body) ?? strategyRoute(route, body) ?? researchRoute(route, body)
    if (routed) {
      if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      return send(res, routed.status, routed.body)
    }

    if (MODEL_ROUTES.has(route) || route.startsWith('GET /v0/analyse/')) {
      if (!sessions.has(sessionId)) return fail(res, 401, 'unauthenticated', 'Sign in required.')
      const session = url.searchParams.get('session') ?? LATEST_SESSION
      if (!isSession(session)) return fail(res, 400, 'bad_request', 'session must be a date like 2026-10-30')
      if (route === 'GET /v0/edge') return send(res, 200, mockEdge(session))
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
        sessions.set(id, DEMO_USER)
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

      case 'DELETE /v0/auth/session': {
        const csrf = cookies.get('pb_csrf')
        if (!csrf || req.headers['x-pb-csrf'] !== csrf) return fail(res, 403, 'csrf', 'Missing or wrong CSRF header.')
        sessions.delete(sessionId)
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
