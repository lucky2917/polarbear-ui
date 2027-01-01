// The cockpit's live tape (D-101): the agent's orders, today's alerts and the filings on the person's stocks, one line
// each, newest first. Every line is the engine's or the journal's own words and figures.

import type { AgentDay, Alert, NewsItem } from '../data/contract.ts'
import { arrow, formatMoneyChange, formatShare } from '../format.ts'
import { markTitle, type Mark } from './trail.ts'

export type TapeKind = 'agent' | 'risk' | 'filing'

export type TapeItem = { key: string; t: number; kind: TapeKind; symbol: string; label: string; text: string; note?: string; sign?: number; url?: string }

// The tape is a glance, not an archive; the Alerts and News on their own pages keep everything.
const MAX_ITEMS = 200

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

type Sources = { marks: readonly Mark[]; journal?: AgentDay; alerts: readonly Alert[]; news: readonly NewsItem[]; watched: ReadonlySet<string> }

export function tapeItems({ marks, journal, alerts, news, watched }: Sources): TapeItem[] {
  const orders = new Map((journal?.orders ?? []).map((o) => [o.symbol, o]))
  const agent = marks.map((mark): TapeItem => {
    const order = orders.get(mark.symbol)
    const net = order?.outcome?.net
    const note = mark.opens
      ? order && `${order.side === 'buy' ? 'outperformer' : 'underperformer'} ${order.rank}`
      : net !== undefined ? `${[arrow(net), formatMoneyChange(net)].filter(Boolean).join(' ')} on the day` : undefined
    return { key: `agent-${mark.orderId}`, t: mark.t, kind: 'agent', symbol: mark.symbol, label: 'Our agent', text: markTitle(mark), note, sign: mark.opens || net === undefined ? undefined : Math.sign(net) }
  })
  const alerted = alerts.map((a, i): TapeItem => ({
    key: `alert-${a.t}-${a.symbol}-${i}`,
    t: a.t,
    kind: a.kind === 'risk' ? 'risk' : 'filing',
    symbol: a.symbol,
    label: a.kind === 'risk' ? `Big-move risk${a.risk === undefined ? '' : ` ${formatShare(a.risk)}`}` : capital(a.category ?? 'filing'),
    text: a.text,
  }))
  const filed = news
    .filter((n) => watched.has(n.symbol))
    .map((n): TapeItem => ({ key: `news-${n.id}`, t: n.t, kind: 'filing', symbol: n.symbol, label: n.category, text: n.headline, url: n.url }))
  return [...agent, ...alerted, ...filed].sort((a, b) => b.t - a.t).slice(0, MAX_ITEMS)
}
