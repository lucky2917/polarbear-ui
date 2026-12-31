// What our AI did on a stock (D-99): the Morning Edge agent's own paper fills, one mark per order, each explained from
// the agent's journal for that session. Nothing is computed beyond grouping the engine's fills by order.

import type { AgentDay, AgentOrder, Side, Trade } from '../data/contract.ts'
import { arrow, formatMoney, formatMoneyChange, formatPrice, formatQty, formatSession, formatShare, sessionWeekday } from '../format.ts'
import { istDate } from './ai.ts'

export type Mark = {
  orderId: string
  symbol: string
  /** The IST session the order filled in. */
  session: string
  side: Side
  qty: number
  /** The fills' price weighted by quantity, in paise. */
  price: number
  /** The first fill. */
  t: number
  /** Opens or adds to the day's position on the stock, rather than closing it. */
  opens: boolean
  intraday: boolean
}

/** One mark per order, oldest first; the day's first order on a stock sets its direction and an order the other way closes it. */
export function marksFromFills(fills: readonly Trade[]): Mark[] {
  const byOrder = new Map<string, Trade[]>()
  for (const fill of fills) byOrder.set(fill.orderId, [...(byOrder.get(fill.orderId) ?? []), fill])
  const marks = [...byOrder].map(([orderId, list]): Mark => {
    const qty = list.reduce((n, f) => n + f.qty, 0)
    const t = Math.min(...list.map((f) => f.t))
    return {
      orderId,
      symbol: list[0].symbol,
      session: istDate(t),
      side: list[0].side,
      qty,
      price: Math.round(list.reduce((sum, f) => sum + f.price * f.qty, 0) / qty),
      t,
      opens: true,
      intraday: list[0].product === 'intraday',
    }
  })
  marks.sort((a, b) => a.t - b.t)
  const direction = new Map<string, Side>()
  for (const mark of marks) {
    const key = `${mark.session}|${mark.symbol}`
    const side = direction.get(key) ?? mark.side
    direction.set(key, side)
    mark.opens = mark.side === side
  }
  return marks
}

/** `Wed 04 Nov`. */
export const shortSession = (session: string) => `${sessionWeekday(session).slice(0, 3)} ${formatSession(session).slice(0, 6)}`

/** `Bought 77 at ₹2,481.40`: what the order did, never a list called buy or sell. */
export function markTitle(mark: Mark): string {
  const at = `${formatQty(mark.qty)} at ₹${formatPrice(mark.price)}`
  if (mark.opens) return `${mark.side === 'buy' ? 'Bought' : 'Sold short'} ${at}`
  return `${mark.side === 'buy' ? 'Bought back' : 'Sold'} ${at}`
}

/** Why the agent placed the order, in the Morning Edge's own figures from the agent's journal. */
export function markWhy(mark: Mark, order: AgentOrder | undefined, day: AgentDay | undefined): string | undefined {
  if (!mark.opens) {
    const stop = day?.lossStop
    if (stop?.closed.includes(mark.symbol)) return `Closed early: the agent's loss limit for the day was hit at ${stop.at}.`
    return mark.intraday ? "Closed before the day's end: the agent's trades are intraday." : undefined
  }
  if (!order) return undefined
  const leader = order.side === 'buy'
  return (
    `${leader ? 'Bought' : 'Sold short'} as expected ${leader ? 'outperformer' : 'underperformer'} ${order.rank} in ${shortSession(mark.session)}'s Morning Edge: ` +
    `a ${formatShare(order.chance)} chance to beat the 500 most traded stocks that day, with ${formatShare(order.weight)} of the ` +
    `${leader ? "outperformers'" : "underperformers'"} money.`
  )
}

/** The order's day on the stock after charges, as the journal recorded it. */
export function markResult(order: AgentOrder | undefined): string | undefined {
  const outcome = order?.outcome
  if (outcome?.net === undefined) return undefined
  const charges = outcome.charges === undefined ? '' : ` after ${formatMoney(outcome.charges)} of charges`
  const net = [arrow(outcome.net), formatMoneyChange(outcome.net)].filter(Boolean).join(' ')
  return `${order!.symbol} that day: ${net}${charges}.`
}
