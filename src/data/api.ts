import type { ApiErrorBody } from './contract.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, { code, message }: ApiErrorBody) {
    super(message)
    this.status = status
    this.code = code
  }
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function readCookie(name: string): string {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

export async function request<T>(method: string, path: string): Promise<T> {
  const headers: Record<string, string> = {}
  if (MUTATING.has(method)) headers['X-PB-CSRF'] = readCookie('pb_csrf')

  const res = await fetch(path, { method, headers })
  if (!res.ok) {
    // A proxy or crashed engine can answer with a non-JSON body.
    const body: ApiErrorBody = await res.json().catch(() => ({ code: 'unknown', message: res.statusText }))
    throw new ApiError(res.status, body)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}
