import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { ApiErrorBody, Me } from '../src/data/contract.ts'

const PORT = 7400
const DEMO_USER: Me = { name: 'Demo User' }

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

function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { Location: location }).end()
}

export function createMockServer(): Server {
  const sessions = new Map<string, Me>()

  return createServer((req, res) => {
    const route = `${req.method} ${new URL(req.url ?? '/', 'http://mock').pathname}`
    const cookies = readCookies(req)
    const sessionId = cookies.get('pb_session') ?? ''

    switch (route) {
      // The mock allowlist is empty: Google accounts are never invited, use demo sign-in.
      case 'GET /v0/auth/google/start':
        return redirect(res, '/signin?error=not_invited')

      case 'GET /v0/mock/signin': {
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
}

if (import.meta.main) {
  createMockServer().listen(PORT, '127.0.0.1', () => console.log(`mock engine on http://127.0.0.1:${PORT}`))
}
