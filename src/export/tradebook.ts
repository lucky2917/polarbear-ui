// An agent's tradebook for a period, from the engine's own records: the trades its account executed (its owner only),
// its orders with their results from the journal, or one line a day.

import { fetchAgentDay, fetchAgentDays, fetchTrades } from '../data/trading.ts'
import type { AgentDay, AgentDaySummary, Page, Trade } from '../data/contract.ts'
import { formatDate, formatTime } from '../format.ts'
import { sectorName } from '../predictions/describe.ts'
import { rupeeCell, toCsv, type Cell } from './csv.ts'
import { inRange, instants, type Range } from './period.ts'

export type ReportId = 'trades' | 'orders' | 'daily'
export type Source = { id: string; name: string; accountId?: string; journal: boolean }
export type Report = { csv: string; rows: number }

const TRADES_HEAD = ['Date', 'Time (IST)', 'Agent', 'Symbol', 'Side', 'Product', 'Quantity', 'Price (INR)', 'Value (INR)', 'Charges (INR)', 'Realised P&L (INR)', 'Order ID', 'Trade ID']
const ORDERS_HEAD = ['Date', 'Agent', 'Rank', 'Symbol', 'Sector', 'Side', 'Quantity', 'Reference price (INR)', 'Probability (%)', 'Weight (%)', 'Status', 'Charges (INR)', 'Net P&L (INR)', 'Note']
const DAILY_HEAD = ['Date', 'Agent', 'Result', 'Orders', 'Day P&L (INR)']

const percent = (share: number): Cell => Number((share * 100).toFixed(2))
const side = (s: 'buy' | 'sell') => (s === 'buy' ? 'Buy' : 'Sell')

export const tradeRow = (agent: string, t: Trade): Cell[] => [
  formatDate(t.t), formatTime(t.t), agent, t.symbol, side(t.side), t.product === 'intraday' ? 'Intraday' : 'Delivery', t.qty, rupeeCell(t.price), rupeeCell(t.price * t.qty),
  rupeeCell(t.charges), rupeeCell(t.realisedPnl), t.orderId, t.id,
]

export const orderRows = (agent: string, day: AgentDay): Cell[][] =>
  (day.orders ?? []).map((o) => [
    day.session, agent, o.rank, o.symbol, sectorName(o.sector), side(o.side), o.qty, rupeeCell(o.price), percent(o.chance), percent(o.weight), o.status, rupeeCell(o.outcome?.charges),
    rupeeCell(o.outcome?.net), o.error === undefined ? undefined : 'Order refused',
  ])

export const dailyRow = (agent: string, d: AgentDaySummary): Cell[] => [d.session, agent, d.skipped === undefined ? 'Traded' : 'Skipped', d.orders, rupeeCell(d.dayPnl)]

/** Every page of a listing, up to `limit` pages so a listing that never ends cannot hang the download. */
async function everyPage<T>(load: (cursor?: string) => Promise<Page<T>>, limit = 200): Promise<T[]> {
  const items: T[] = []
  let cursor: string | undefined
  for (let page = 0; page < limit; page++) {
    const { items: more, next } = await load(cursor)
    items.push(...more)
    if (next === null) return items
    cursor = next
  }
  throw new Error('This period holds too many trades for one file. Choose a shorter one.')
}

const byTime = (a: Trade, b: Trade) => a.t - b.t

export async function buildReport(report: ReportId, source: Source, range: Range): Promise<Report> {
  if (report === 'trades') {
    if (!source.accountId) throw new Error('This account shares its trades with its owner only.')
    const account = source.accountId
    const span = instants(range)
    const trades = await everyPage((cursor) => fetchTrades({ account, from: span.from, to: span.to, cursor }))
    // The engine's `to` may include the instant itself, which belongs to the next day.
    const rows = trades.filter((t) => t.t >= span.from && t.t < span.to).sort(byTime).map((t) => tradeRow(source.name, t))
    return { csv: toCsv(TRADES_HEAD, rows), rows: rows.length }
  }
  const days = (await fetchAgentDays(source.id)).items.filter((d) => inRange(d.session, range)).sort((a, b) => a.session.localeCompare(b.session))
  if (report === 'daily') return { csv: toCsv(DAILY_HEAD, days.map((d) => dailyRow(source.name, d))), rows: days.length }
  const rows: Cell[][] = []
  // One day at a time: a year of journals at once would crowd out the page's own requests.
  for (const d of days) if (d.orders > 0) rows.push(...orderRows(source.name, await fetchAgentDay(source.id, d.session)))
  return { csv: toCsv(ORDERS_HEAD, rows), rows: rows.length }
}

export function fileName(report: ReportId, source: Source, { from, to }: Range): string {
  const name = source.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `polarbear_${name}_${{ trades: 'tradebook', orders: 'orders', daily: 'daily-pnl' }[report]}_${from}_to_${to}.csv`
}
