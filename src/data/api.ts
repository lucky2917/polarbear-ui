import type { ApiErrorBody } from './contract.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** The whole error body, with any fields beyond the code and message (a 402's balance and cost). */
  readonly body: ApiErrorBody & Record<string, unknown>

  constructor(status: number, body: ApiErrorBody & Record<string, unknown>) {
    super(body.message)
    this.status = status
    this.code = body.code
    this.body = body
  }
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function readCookie(name: string): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

/** A response's JSON body, or its error as an ApiError. */
export async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    // A proxy or crashed engine can answer with a non-JSON body.
    const body: ApiErrorBody = await res.json().catch(() => ({ code: 'unknown', message: res.statusText }))
    throw new ApiError(res.status, body)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (MUTATING.has(method)) headers['X-PB-CSRF'] = readCookie('pb_csrf')
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  return readJson<T>(res)
}
