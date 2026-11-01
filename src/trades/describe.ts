import { istInstant } from '../agent/describe.ts'
import type { TradeReport } from '../data/contract.ts'
import { formatDate, formatQty, formatSession, formatTime } from '../format.ts'

/** The engine's limits on what it reads. */
export const MAX_FILE_BYTES = 2_000_000
export const MAX_NAME = 120

export const TOO_LARGE = 'This file is over 2 MB. Export a shorter date range and try again.'
export const UNREADABLE = 'The browser could not read this file. Pick it again.'

export const TRADE_CHECK_TEXT = new Map([['core_unavailable', 'Trade check is not available right now.']])

/** The columns any broker's export needs, with a buy and the sell that closes it. */
export const TEMPLATE = [
  'symbol,side,quantity,price,time',
  'RELIANCE,buy,10,2850.50,2026-10-30 09:20:15',
  'RELIANCE,sell,10,2862.00,2026-10-30 14:45:02',
  '',
].join('\n')

/** A month of made-up Zerodha fills shipped with the UI, so anyone can see a report (D-51). */
export const SAMPLE_HREF = '/sample-tradebook.csv'
export const SAMPLE_NAME = 'sample-tradebook.csv'

export const TEMPLATE_HREF = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`

const plural = (n: number, word: string) => `${formatQty(n)} ${word}${n === 1 ? '' : 's'}`

/** The dates the file covers and how much of it was scored. */
export function coverage(r: Pick<TradeReport, 'from' | 'to' | 'fills' | 'roundTrips' | 'open'>): string {
  const dates = r.from === r.to ? formatSession(r.from) : `${formatSession(r.from)} to ${formatSession(r.to)}`
  const open = r.open > 0 ? `, ${formatQty(r.open)} still open` : ''
  return `${dates}: ${plural(r.fills, 'fill')} read, ${plural(r.roundTrips, 'round trip')}${open}.`
}

/** Core's ISO time as an IST date and time; text that does not parse is shown as sent. */
export function istStamp(at: string): string {
  const ms = istInstant(at)
  return Number.isNaN(ms) ? at : `${formatDate(ms)} ${formatTime(ms)}`
}

const CHIPS = {
  good: { label: 'Good', tone: 'up' },
  warning: { label: 'Warning', tone: 'warn' },
  info: { label: 'Info', tone: 'muted' },
} as const

/** A finding's chip; a tone core adds later reads as information. */
export const findingChip = (tone: string) => (Object.hasOwn(CHIPS, tone) ? CHIPS[tone as keyof typeof CHIPS] : CHIPS.info)
