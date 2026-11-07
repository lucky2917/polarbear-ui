import { readFileSync } from 'node:fs'
import type { ApiErrorBody, TradeReport } from '../src/data/contract.ts'

const fixture = (name: string): TradeReport => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
// A month of a retail trader's NSE cash trades, priced at standard Indian charges, as core reports it.
const REPORT = fixture('trade-report.json')
// Core's real report on fixtures/tradebook-fno.csv, three made-up months of stocks, NIFTY futures and weekly options.
const FNO_REPORT = fixture('trade-report-fno.json')
// A Zerodha F&O row: its segment column reads FO or NFO.
const FNO_ROW = /^[^,\n]*(?:,[^,\n]*){3},N?FO,/m
const MAX_NAME = 120
const MAX_BYTES = 2_000_000
const ZERODHA = ['symbol', 'trade_type', 'quantity', 'price', 'order_execution_time', 'segment']
const NEEDED = ['symbol', 'side', 'quantity', 'price', 'time']
const PRO_FINDINGS = new Set(['overtrading', 'expiry_day', 'held_to_expiry', 'deep_otm', 'fno_charges'])
const FREE_HABITS = 3

/**
 * Without Pro's fullTradeCheck, as the engine cuts it (D-68): no Pro findings, the first 3 costly habits, a count of the
 * rest, and no what-if or months; the habits' total stays.
 */
export function lockProParts(report: TradeReport): TradeReport {
  let habits = 0
  const findings = report.findings.filter((f) => {
    if (PRO_FINDINGS.has(f.id)) return false
    if (f.tone !== 'warning' || f.id === 'charges') return true
    habits += 1
    return habits <= FREE_HABITS
  })
  return { ...report, findings, whatIf: [], byMonth: [], locked: { findings: report.findings.length - findings.length } }
}

type Reply = { status: number; body: TradeReport | ApiErrorBody }

/**
 * The reply for `POST /v0/trades/analyse`, or undefined for any other route. A Zerodha tradebook or a file
 * with the needed columns by name gets the fixture's report, the F&O one when it has F&O rows; a file missing
 * columns gets core's message.
 */
export function tradesRoute(route: string, body: unknown, full: boolean): Reply | undefined {
  if (route !== 'POST /v0/trades/analyse') return undefined
  const { name, text } = (body ?? {}) as { name?: unknown; text?: unknown }
  if (typeof name !== 'string' || name.length < 1 || name.length > MAX_NAME || typeof text !== 'string') {
    return { status: 400, body: { code: 'bad_request', message: `name must be 1 to ${MAX_NAME} characters and text the file's text` } }
  }
  if (Buffer.byteLength(text) > MAX_BYTES) return { status: 413, body: { code: 'payload_too_large', message: 'the file is larger than 2 MB' } }
  const columns = new Set(text.split(/\r?\n/, 1)[0].split(',').map((c) => c.trim().toLowerCase()))
  const read = FNO_ROW.test(text) ? FNO_REPORT : REPORT
  const report = full ? read : lockProParts(read)
  if (ZERODHA.every((c) => columns.has(c))) return { status: 200, body: { ...report, broker: 'Zerodha' } }
  const missing = NEEDED.filter((c) => !columns.has(c))
  if (missing.length > 0) {
    const message = `the file needs columns for ${missing.join(', ')}; a tradebook needs symbol, side, quantity, price and time`
    return { status: 422, body: { code: 'unreadable_file', message } }
  }
  return { status: 200, body: { ...report, broker: 'Columns by name' } }
}
