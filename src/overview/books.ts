// The accounts the overview can show, from two sources that keep their own shapes: the owner's brokers (rupees) and the
// agents' paper accounts (paise). Everything leaves here in paise.

import type { AgentAccount, AgentConfig, AgentDay, LiveBroker, LiveBrokerId, LiveStatus } from '../data/contract.ts'
import { agentName, isSenior, liveState } from '../agent/describe.ts'
import { formatQty } from '../format.ts'

export type Held = { symbol: string; qty: number; entry: number; last: number; pnl: number; book: string }
export type Sent = {
  symbol: string
  side: 'buy' | 'sell'
  qty: number
  /** What the plan would pay: a broker order's limit, or the price a paper order was sized at. */
  planned: number
  status: string
  net?: number
  rank?: number
  chance?: number
  weight?: number
  sector?: string
}

export type Book = {
  id: string
  name: string
  real: boolean
  /** The broker's or the agents' group, for the list. */
  group: 'live' | 'edge' | 'trader'
  state: string
  capital?: number
  pnl?: number
  charges?: number
  /** The loss that stops the account for the day, as a positive amount. */
  lossLimit?: number
  held: Held[]
  sent?: Sent[]
  accountId?: string
}

export const ALL_LIVE = 'live'
export const BROKER_NAMES: Record<LiveBrokerId, string> = { fyers: 'Fyers', zerodha: 'Zerodha' }

// The Morning Edge agents stop for the day at this share of their own money (since 4 Nov 2026).
const AGENT_LOSS_LIMIT = 0.05
const PAISE = 100
const paise = (rupees: number) => Math.round(rupees * PAISE)

/** A broker's exchange-prefixed symbol as the rest of the app names it. */
export const plainSymbol = (symbol: string) => symbol.replace(/^NSE:|-EQ$/g, '')

// Fyers' order statuses (API v3 appendix); core maps Zerodha's onto the same codes.
export const ORDER_STATUS: Record<number, string> = { 1: 'Cancelled', 2: 'Filled', 4: 'In transit', 5: 'Rejected', 6: 'Pending', 7: 'Expired' }

const open = (n: number) => `${formatQty(n)} open position${n === 1 ? '' : 's'}`

export function brokerState(view: LiveBroker): string {
  if (!view.configured) return 'Not set up'
  if (view.stopRequested || view.today?.stopped) return 'Stopped for today'
  if (!view.connected) return 'Not connected'
  if (view.today?.squared_off) return 'Closed for the day'
  const held = view.fyers?.positions.filter((p) => p.netQty !== 0).length ?? 0
  return held > 0 ? open(held) : 'Connected'
}

function brokerBook(id: LiveBrokerId, view: LiveBroker, lossStop: number): Book {
  const account = view.fyers
  const placed = new Map(account?.orders.map((o) => [o.id, o]))
  return {
    id,
    name: BROKER_NAMES[id],
    real: true,
    group: 'live',
    state: brokerState(view),
    capital: account ? paise(account.balance) : undefined,
    pnl: account?.overall.pl_total === undefined ? undefined : paise(account.overall.pl_total),
    lossLimit: account ? paise(account.balance * lossStop) : undefined,
    held: (account?.positions ?? [])
      .filter((p) => p.netQty !== 0)
      .map((p) => ({ symbol: plainSymbol(p.symbol), qty: p.netQty, entry: paise(p.netAvg), last: paise(p.ltp), pnl: paise(p.pl), book: BROKER_NAMES[id] })),
    sent: (view.today?.orders ?? []).map((o) => {
      const at = o.id ? placed.get(o.id) : undefined
      const status = o.shadow ? 'Dry run' : at ? (ORDER_STATUS[at.status] ?? String(at.status)) : o.unsure ? 'Unconfirmed' : o.ok ? 'Sent' : 'Refused'
      return { symbol: plainSymbol(o.symbol), side: o.side, qty: o.qty, planned: paise(o.limit), status }
    }),
  }
}

const total = (values: (number | undefined)[]) => {
  const known = values.filter((v) => v !== undefined)
  return known.length === 0 ? undefined : known.reduce((a, b) => a + b, 0)
}

/** The owner's brokers, led by both together once there are two that report. */
export function liveBooks(status: LiveStatus): Book[] {
  const books = [brokerBook('fyers', status, status.lossStop), ...(status.zerodha ? [brokerBook('zerodha', status.zerodha, status.lossStop)] : [])]
  const reporting = books.filter((b) => b.pnl !== undefined)
  if (reporting.length < 2) return books
  return [
    {
      id: ALL_LIVE,
      name: 'All live accounts',
      real: true,
      group: 'live',
      state: open(total(books.map((b) => b.held.length)) ?? 0),
      capital: total(books.map((b) => b.capital)),
      pnl: total(books.map((b) => b.pnl)),
      held: books.flatMap((b) => b.held),
      sent: books.flatMap((b) => b.sent ?? []),
    },
    ...books,
  ]
}

export function paperBook(agent: AgentConfig, account: AgentAccount | undefined, asOfT: number, journal?: AgentDay): Book {
  const trader = isSenior(agent.id)
  return {
    id: agent.id,
    name: agentName(agent.name),
    real: false,
    group: trader ? 'trader' : 'edge',
    state: liveState(account, journal, asOfT) ?? 'No figures yet',
    capital: agent.capital,
    // An account that placed nothing today has no result today, rather than a result of zero.
    pnl: account && account.ordersPlaced > 0 ? account.dayPnl : undefined,
    charges: account?.chargesToday,
    lossLimit: trader ? undefined : Math.round(agent.capital * AGENT_LOSS_LIMIT),
    held: (account?.positions ?? []).filter((p) => p.qty !== 0).map((p) => ({ symbol: p.symbol, qty: p.qty, entry: p.avgPrice, last: p.ltp, pnl: p.pnl, book: agentName(agent.name) })),
    accountId: account?.accountId,
  }
}

export const journalOrders = (day: AgentDay | undefined): Sent[] =>
  (day?.orders ?? []).map((o) => ({
    symbol: o.symbol,
    side: o.side,
    qty: o.qty,
    planned: o.price,
    status: o.error === undefined ? (o.status ?? 'Sent') : 'Refused',
    net: o.outcome?.net,
    rank: o.rank,
    chance: o.chance,
    weight: o.weight,
    sector: o.sector,
  }))

/**
 * The order behind a stock on screen. The journal can still end on an earlier day after today's positions open, and that
 * day's order says nothing about them, so a position is explained only by an order of its own day.
 */
export const orderFor = (sent: Sent[], symbol: string, held: boolean, past: boolean): Sent | undefined =>
  held && past ? undefined : sent.find((o) => o.symbol === symbol)

/** How far the day can still fall before the account stops; never below nothing. */
export const roomLeft = (book: Book): number | undefined =>
  book.lossLimit === undefined ? undefined : Math.max(0, book.lossLimit + (book.pnl ?? 0))

/** What the plan and the market did to the entry, in percent; positive is a worse price than planned. */
export function slippage(held: Held, sent: Sent | undefined): number | undefined {
  if (!sent || sent.planned <= 0) return undefined
  return ((held.entry - sent.planned) / sent.planned) * 100 * Math.sign(held.qty)
}
