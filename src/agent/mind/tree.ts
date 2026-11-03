// The tree the agents' steps form (platform contract section 11), and the real numbers each step hands to the next.
// Nothing here is invented: a number shows only when core's line carries it.

import { formatPercent, formatQty, formatShare } from '../../format.ts'
import type { MindNode, MindNodes } from './events.ts'

export const INPUTS = ['edge', 'prices', 'bans', 'tradability', 'turnover'] as const
export const STEPS = ['account', 'sizing', 'checks', 'basket', 'orders', 'seal', 'watch', 'stop', 'close'] as const

export const STAGE_NAMES: Record<string, string> = {
  plan: 'Morning plan',
  edge: 'Morning Edge picks',
  prices: 'Pre-open prices',
  bans: 'F&O bans',
  tradability: 'Short screen',
  turnover: 'Turnover',
  agent: 'Agent',
  account: 'Account',
  sizing: 'Sizing',
  checks: 'Checks',
  basket: 'Basket',
  orders: 'Orders',
  order: 'Order',
  seal: 'Seal',
  watch: 'Watch',
  stop: 'Loss stop',
  close: 'Close',
  setup: 'Setup',
  skip: 'No trade',
  opened: 'Opened',
  closed: 'Closed',
  waiting: 'Waiting',
  error: 'Error',
}

export const stageName = (stage: string | undefined) => (stage === undefined ? 'Step' : (STAGE_NAMES[stage] ?? stage))

/** One stage of an agent's day; the watch notes through the day are one step whose `node` is the latest note. */
export type Step = { stage: string; node: MindNode; notes: MindNode[] }

export type Branch = { node: MindNode; steps: Step[]; orders: MindNode[] }

export type MindTree = { plan?: MindNode; inputs: MindNode[]; agents: Branch[] }

const order = (stage: string, list: readonly string[]) => {
  const i = list.indexOf(stage)
  return i === -1 ? list.length : i
}

/** The session's tree from its merged steps; with a restarted session, the latest plan. Steps outside the tree are left out. */
export function buildTree(nodes: MindNodes): MindTree {
  const children = new Map<string, MindNode[]>()
  let plan: MindNode | undefined
  for (const node of nodes.values()) {
    if (node.stage === undefined) continue
    if (node.stage === 'plan' && node.parent === null) plan = node
    if (node.parent === null) continue
    const kids = children.get(node.parent)
    if (kids) kids.push(node)
    else children.set(node.parent, [node])
  }
  if (plan === undefined) return { inputs: [], agents: [] }
  const under = (id: string) => children.get(id) ?? []
  const inputs = under(plan.id)
    .filter((n) => (INPUTS as readonly string[]).includes(n.stage!))
    .sort((a, b) => order(a.stage!, INPUTS) - order(b.stage!, INPUTS))
  // An agent running as its own process (the F&O agent) cannot hang under the morning plan, so it stands at the top.
  const standalone = [...nodes.values()].filter((n) => n.stage === 'agent' && n.parent === null)
  const agents = [...under(plan.id).filter((n) => n.stage === 'agent'), ...standalone]
    .map((node): Branch => {
      const steps: Step[] = []
      for (const kid of under(node.id)) {
        const watch = kid.stage === 'watch' ? steps.find((s) => s.stage === 'watch') : undefined
        if (watch) {
          watch.notes.push(kid)
          watch.node = kid
        } else {
          steps.push({ stage: kid.stage!, node: kid, notes: [kid] })
        }
      }
      steps.sort((a, b) => order(a.stage, STEPS) - order(b.stage, STEPS))
      const orders = steps.filter((s) => s.stage === 'orders').flatMap((s) => under(s.node.id).filter((n) => n.stage === 'order'))
      return { node, steps, orders }
    })
  return { plan, inputs, agents }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const list = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined)
const record = (v: unknown): Record<string, unknown> | undefined => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)
const count = (n: number, one: string, many = `${one}s`) => `${formatQty(n)} ${n === 1 ? one : many}`

/** Core's money is whole rupees with paise as decimals; shown with Indian grouping and no paise. */
export const rupees = (r: number) => `${r < 0 ? '-' : ''}₹${formatQty(Math.abs(Math.round(r)))}`
export const rupeesChange = (r: number) => (Math.round(r) > 0 ? `+${rupees(r)}` : rupees(r))

/** The day's P&L, with its share of the agent's own money when that is known. */
/** The day's P&L short enough for an agent's box: the rupees, and their share of its own money when known. */
export const boxPnl = (pnl: number, capital?: number) =>
  capital === undefined || capital <= 0 ? rupeesChange(pnl) : `${rupeesChange(pnl)} · ${formatPercent((pnl / capital) * 100)}`

export const dayPnlText = (pnl: number, capital?: number) =>
  capital === undefined || capital <= 0 ? `day P&L ${rupeesChange(pnl)}` : `day P&L ${rupeesChange(pnl)} (${formatPercent((pnl / capital) * 100)})`

/** The orders a branch has placed so far against those its basket holds. */
export function orderTally(branch: Branch) {
  const basket = branch.steps.find((s) => s.stage === 'basket')?.node
  return {
    planned: list(basket?.data.orders)?.length,
    sent: branch.orders.filter((o) => o.state === 'done').length,
    refused: branch.orders.filter((o) => o.state === 'failed').length,
    placed: branch.orders.length,
  }
}

/** The day's P&L by the latest close, stop or watch note, in rupees. */
export function dayPnl(branch: Branch): number | undefined {
  for (const stage of ['close', 'stop', 'watch']) {
    const value = num(branch.steps.find((s) => s.stage === stage)?.node.data.dayPnl)
    if (value !== undefined) return value
  }
  return undefined
}

/**
 * The few real numbers a step hands on, for its node and the link to the next step: `500 ranked → 50 picks`,
 * `24 orders for ₹10,00,000`. Undefined when core's line carries none.
 */
export function handOff(node: MindNode, branch?: Branch): string | undefined {
  const d = node.data
  switch (node.stage) {
    case 'edge': {
      const ranked = num(d.ranked)
      const picks = (list(d.leaders)?.length ?? 0) + (list(d.laggards)?.length ?? 0)
      if (ranked === undefined || picks === 0) return undefined
      return `${formatQty(ranked)} ranked → ${count(picks, 'pick')}`
    }
    case 'prices': {
      const priced = num(d.priced)
      const picks = num(d.picks)
      return priced === undefined || picks === undefined ? undefined : `${formatQty(priced)} of ${formatQty(picks)} priced`
    }
    case 'bans': {
      const banned = list(d.banned)
      return banned === undefined ? undefined : `${formatQty(banned.length)} banned`
    }
    case 'tradability': {
      const barred = record(d.barred)
      return barred === undefined ? undefined : `${count(Object.keys(barred).length, 'short')} barred`
    }
    case 'agent': {
      const capital = num(d.capital)
      return capital === undefined ? undefined : rupees(capital)
    }
    case 'account': {
      const equity = num(d.equity)
      return equity === undefined ? undefined : `equity ${rupees(equity)}`
    }
    case 'sizing': {
      const size = num(d.size)
      return size === undefined ? undefined : `${formatShare(size, 0)} of equity`
    }
    case 'checks': {
      const problems = list(d.problems)
      return problems === undefined ? undefined : problems.length === 0 ? 'no problems' : count(problems.length, 'problem')
    }
    case 'basket': {
      const orders = list(d.orders)
      const capital = num(d.capital)
      const leverage = num(d.leverage)
      const exposure = num(d.exposure)
      if (orders === undefined) return undefined
      if (capital !== undefined && exposure !== undefined && leverage !== undefined && leverage > 1) {
        return `${count(orders.length, 'position')} for ${rupees(exposure)} (${leverage}x ${rupees(capital)})`
      }
      return capital === undefined ? count(orders.length, 'order') : `${count(orders.length, 'order')} for ${rupees(capital)}`
    }
    case 'orders': {
      if (branch === undefined) return undefined
      const t = orderTally(branch)
      if (node.state === 'running' && t.planned !== undefined) return `placing ${formatQty(t.placed)} of ${formatQty(t.planned)}`
      if (t.placed === 0) return undefined
      return t.refused === 0 ? `${formatQty(t.sent)} sent` : `${formatQty(t.sent)} sent, ${formatQty(t.refused)} refused`
    }
    case 'order': {
      const rank = num(d.rank)
      const chance = num(d.chance)
      const parts = [rank === undefined ? undefined : `#${rank}`, chance === undefined ? undefined : formatShare(chance, 0)]
      const text = parts.filter(Boolean).join(' · ')
      return text === '' ? undefined : text
    }
    case 'watch':
    case 'stop':
    case 'close': {
      const pnl = num(d.dayPnl)
      return pnl === undefined ? undefined : dayPnlText(pnl, branch && num(branch.node.data.capital))
    }
    default:
      return undefined
  }
}

/** The session told in its real numbers, from the inputs to the orders: one segment per stage that has spoken. */
export function story(tree: MindTree, focus?: Branch): string[] {
  const edge = tree.inputs.find((n) => n.stage === 'edge')
  const ranked = num(edge?.data.ranked)
  const picks = (list(edge?.data.leaders)?.length ?? 0) + (list(edge?.data.laggards)?.length ?? 0)
  const parts: (string | undefined)[] = [
    ranked === undefined ? undefined : `${formatQty(ranked)} ranked`,
    picks === 0 ? undefined : count(picks, 'pick'),
  ]
  const branches = focus ? [focus] : tree.agents
  if (focus) {
    const basket = focus.steps.find((s) => s.stage === 'basket')?.node
    parts.push(basket ? handOff(basket) : undefined)
  } else if (branches.length > 0) {
    parts.push(count(branches.length, 'agent'))
  }
  const tallies = branches.map(orderTally)
  const placed = tallies.reduce((sum, t) => sum + t.placed, 0)
  if (placed > 0) {
    const sent = tallies.reduce((sum, t) => sum + t.sent, 0)
    const refused = tallies.reduce((sum, t) => sum + t.refused, 0)
    if (!focus) parts.push(count(placed, 'order'))
    parts.push(refused > 0 ? `${formatQty(sent)} sent, ${formatQty(refused)} refused` : `${formatQty(sent)} sent`)
  }
  if (focus) {
    const pnl = dayPnl(focus)
    if (pnl !== undefined) parts.push(dayPnlText(pnl, num(focus.node.data.capital)))
  }
  return parts.filter((p): p is string => p !== undefined)
}
