import { readFileSync } from 'node:fs'
import type { ApiErrorBody, TradeReport } from '../src/data/contract.ts'

// A month of a retail trader's NSE cash trades, priced at standard Indian charges, as core reports it.
const REPORT: TradeReport = JSON.parse(readFileSync(new URL('./fixtures/trade-report.json', import.meta.url), 'utf8'))
const MAX_NAME = 120
const MAX_BYTES = 2_000_000
const ZERODHA = ['symbol', 'trade_type', 'quantity', 'price', 'order_execution_time', 'segment']
const NEEDED = ['symbol', 'side', 'quantity', 'price', 'time']

type Reply = { status: number; body: TradeReport | ApiErrorBody }

/**
 * The reply for `POST /v0/trades/analyse`, or undefined for any other route. A Zerodha tradebook or a file
 * with the needed columns by name gets the fixture's report; a file missing columns gets core's message.
 */
export function tradesRoute(route: string, body: unknown): Reply | undefined {
  if (route !== 'POST /v0/trades/analyse') return undefined
  const { name, text } = (body ?? {}) as { name?: unknown; text?: unknown }
  if (typeof name !== 'string' || name.length < 1 || name.length > MAX_NAME || typeof text !== 'string') {
    return { status: 400, body: { code: 'bad_request', message: `name must be 1 to ${MAX_NAME} characters and text the file's text` } }
  }
  if (Buffer.byteLength(text) > MAX_BYTES) return { status: 413, body: { code: 'payload_too_large', message: 'the file is larger than 2 MB' } }
  const columns = new Set(text.split(/\r?\n/, 1)[0].split(',').map((c) => c.trim().toLowerCase()))
  if (ZERODHA.every((c) => columns.has(c))) return { status: 200, body: { ...REPORT, broker: 'Zerodha' } }
  const missing = NEEDED.filter((c) => !columns.has(c))
  if (missing.length > 0) {
    const message = `the file needs columns for ${missing.join(', ')}; a tradebook needs symbol, side, quantity, price and time`
    return { status: 422, body: { code: 'unreadable_file', message } }
  }
  return { status: 200, body: { ...REPORT, broker: 'Columns by name' } }
}
