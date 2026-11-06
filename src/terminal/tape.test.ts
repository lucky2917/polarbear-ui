import { describe, expect, test } from 'vitest'
import type { AgentDay, Alert, NewsItem } from '../data/contract.ts'
import { tapeItems } from './tape.ts'
import type { Mark } from './trail.ts'

const mark = (orderId: string, opens: boolean, t: number): Mark => ({ orderId, symbol: 'TCS', session: '2026-11-04', side: opens ? 'buy' : 'sell', qty: 77, price: 248140, t, opens, intraday: true })
const journal = { orders: [{ symbol: 'TCS', side: 'buy', rank: 19, outcome: { fills: 4, net: -378209 } }] } as AgentDay
const alerts: Alert[] = [
  { kind: 'risk', symbol: 'PFC', t: 30, text: 'big-move risk in the next 30 minutes', risk: 0.054 },
  { kind: 'filing', symbol: 'CIPLA', t: 20, text: 'management filing', category: 'management' },
]
const news: NewsItem[] = [
  { id: 'n1', symbol: 'INFY', t: 25, category: 'Press Release', headline: 'Infosys press release', url: 'https://nse/x.pdf' },
  { id: 'n2', symbol: 'ZZZ', t: 26, category: 'Other', headline: 'not watched', url: 'https://nse/y.pdf' },
]

describe('the live tape (D-101)', () => {
  test("merges the agent's orders, alerts and the person's filings, newest first, in their own words", () => {
    const items = tapeItems({ marks: [mark('1', true, 10), mark('2', false, 40)], journal, alerts, news, watched: new Set(['INFY']) })
    expect(items.map((i) => i.key)).toEqual(['agent-2', 'alert-30-PFC-0', 'news-n1', 'alert-20-CIPLA-1', 'agent-1'])
    expect(items[0]).toMatchObject({ label: 'Our agent', text: 'Sold 77 at ₹2,481.40', note: '▼ -₹3,782.09 on the day', sign: -1 })
    expect(items[1]).toMatchObject({ kind: 'risk', label: 'Big-move risk 5.4%' })
    expect(items[3]).toMatchObject({ kind: 'filing', label: 'Management' })
    expect(items[4]).toMatchObject({ text: 'Bought 77 at ₹2,481.40', note: 'likely leader 19' })
  })
})
