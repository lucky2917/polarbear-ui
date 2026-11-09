// The Senior Trader's events, read into what its page shows. Core writes them as Mind lines; a line that moves data
// between two parts of the desk names them in `data.flow`. Anything this page does not know is left out, never thrown on.

import { mergeLines, type MindData, type MindLine, type MindNode, type MindNodes, type MindState } from '../agent/mind/events.ts'

export const NODES = [
  { id: 'src_nse', label: 'NSE', column: 0 },
  { id: 'src_news', label: 'News', column: 0 },
  { id: 'src_prices', label: 'Market prices', column: 0 },
  { id: 'src_world', label: 'World cues', column: 0 },
  { id: 'desk_premarket', label: 'Pre-market desk', column: 1 },
  { id: 'desk_news', label: 'News desk', column: 1 },
  { id: 'desk_market', label: 'Market desk', column: 1 },
  { id: 'desk_positions', label: 'Position desk', column: 1 },
  { id: 'desk_risk', label: 'Risk watch', column: 1 },
  { id: 'p_edge', label: 'Morning Edge', column: 2 },
  { id: 'p_research', label: 'Research Desk', column: 2 },
  { id: 'p_strategy', label: 'Strategy Builder', column: 2 },
  { id: 'p_tradecheck', label: 'Trade check', column: 2 },
  { id: 'p_alerts', label: 'Alerts', column: 2 },
  { id: 'trader', label: 'Senior Trader', column: 3 },
  { id: 'gate', label: 'Trade gate', column: 4 },
  { id: 'engine', label: 'Paper engine', column: 4 },
  { id: 'evidence', label: 'Evidence', column: 5 },
] as const satisfies readonly { id: string; label: string; column: 0 | 1 | 2 | 3 | 4 | 5 }[]

export type NodeId = (typeof NODES)[number]['id']

const STAGES = new Set(['plan', 'desk', 'report', 'receipt', 'decision', 'ticket', 'gate', 'order', 'fill', 'score', 'note', 'slot'])
const NODE_IDS: ReadonlySet<string> = new Set(NODES.map((n) => n.id))
const isNode = (v: unknown): v is NodeId => typeof v === 'string' && NODE_IDS.has(v)

export type Flow = { from: NodeId; to: NodeId; t: number; label: string; failed: boolean }
export type NodeActivity = { count: number; lastT: number | null }

export type TicketView = {
  id: string
  t: number
  ticketId?: string
  part?: string
  action?: string
  symbol?: string
  what?: string
  /** Core's reasons. One that names another step reads as that step's label, and one that names a receipt links to it. */
  why: { text: string; receipt?: string }[]
  expect?: string
  wrongIf?: string
  sizeReason?: string
  /** A share, 0 to 1, of the sleeve's daily loss limit, or core's own words for it. */
  riskUsed?: number | string
  deviation?: string
  result?: string
  nodes: NodeId[]
}

export type ReceiptView = { id: string; t: number; product?: string; input?: string; output?: string; ms?: number; ok?: boolean; nodes: NodeId[] }
type Veto = { symbol: string; reason: string }
type SleeveCall = { symbol: string; side?: string; rupees?: number; why?: string }
type WisdomLine = { id: string; text: string; evidence: string }

export type SeniorState = {
  nodes: Record<NodeId, NodeActivity>
  flows: Flow[]
  plan: { multiplier: number | null; vetoes: Veto[]; sleeve: SleeveCall[]; note: string | null }
  tickets: TicketView[]
  receipts: ReceiptView[]
  slots: { agent: string; label: string }[]
  wisdom: WisdomLine[]
  /** The day's root step: open while the trader works, closed after its review. */
  day: { state: MindState; t0: number; t: number } | null
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const records = (v: unknown): MindData[] => (Array.isArray(v) ? v.filter((x): x is MindData => typeof x === 'object' && x !== null && !Array.isArray(x)) : [])
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter((s) => s !== undefined) : [text(v)].filter((s) => s !== undefined))

/** The plan from core's plan decision; without one, a note written before the first ticket says why. */
function planOf(decision: MindNode | undefined, note: MindNode | undefined): SeniorState['plan'] {
  const data = decision?.data ?? {}
  return {
    multiplier: num(data.multiplier) ?? null,
    vetoes: records(data.vetoes).flatMap((v) => {
      const symbol = text(v.symbol)
      return symbol ? [{ symbol, reason: text(v.reason) ?? '' }] : []
    }),
    sleeve: records(data.sleeve).flatMap((s) => {
      const symbol = text(s.symbol)
      return symbol ? [{ symbol, side: text(s.side), rupees: num(s.rupees), why: text(s.why) }] : []
    }),
    note: text(data.note) ?? text(note?.detail) ?? text(note?.label) ?? null,
  }
}

function ticketOf(n: MindNode, nodes: NodeId[], steps: MindNodes): TicketView {
  const d = n.data
  const risk = d.riskUsed
  return {
    id: n.id,
    t: n.t0,
    ticketId: text(d.ticketId),
    part: text(d.part),
    action: text(d.action),
    symbol: text(d.symbol),
    what: text(d.what),
    why: texts(d.why).map((entry) => {
      const cited = steps.get(entry)
      if (!cited) return { text: entry }
      return { text: cited.label ?? entry, ...(cited.stage === 'receipt' && { receipt: entry }) }
    }),
    expect: text(d.expect),
    wrongIf: text(d.wrongIf),
    sizeReason: text(d.sizeReason),
    riskUsed: num(risk) ?? text(risk),
    deviation: text(d.deviation),
    result: text(d.result),
    nodes,
  }
}

const receiptOf = (n: MindNode, nodes: NodeId[]): ReceiptView => ({
  id: n.id,
  t: n.t0,
  product: text(n.data.product),
  input: text(n.data.input),
  output: text(n.data.output),
  ms: num(n.data.ms),
  ok: typeof n.data.ok === 'boolean' ? n.data.ok : undefined,
  nodes,
})

/** Everything the page shows, from the lines in the order core wrote them. */
export function seniorState(lines: readonly MindLine[]): SeniorState {
  const merged = mergeLines(new Map(), lines)
  const nodes = Object.fromEntries(NODES.map((n) => [n.id, { count: 0, lastT: null }])) as Record<NodeId, NodeActivity>
  const flows: Flow[] = []
  const touched = new Map<string, Set<NodeId>>()
  const read = new Set<string>()
  for (const line of lines) {
    // A line core wrote twice, as a retried write can, moves data once.
    const key = `${line.id}|${line.t}`
    if (read.has(key)) continue
    read.add(key)
    const step = merged.get(line.id)
    const stage = line.stage ?? step?.stage
    const flow = line.data?.flow as { from?: unknown; to?: unknown } | undefined
    if (!STAGES.has(stage ?? '') || !isNode(flow?.from) || !isNode(flow?.to)) continue
    const { from, to } = flow
    flows.push({ from, to, t: line.t, label: line.label ?? '', failed: line.state === 'failed' || line.data?.ok === false })
    for (const id of new Set([from, to])) {
      nodes[id] = { count: nodes[id].count + 1, lastT: Math.max(nodes[id].lastT ?? line.t, line.t) }
    }
    const seen = touched.get(line.id) ?? new Set()
    touched.set(line.id, seen.add(from).add(to))
  }

  const steps = [...merged.values()]
  const of = (stage: string) => steps.filter((n) => n.stage === stage)
  const nodesOf = (n: MindNode) => [...(touched.get(n.id) ?? [])]
  // A restart the same day opens a new root; the earlier one never closes.
  const root = steps.findLast((n) => n.stage === 'plan' && n.parent === null)
  const firstTicket = of('ticket').reduce((first, n) => Math.min(first, n.t0), Infinity)
  return {
    nodes,
    flows,
    plan: planOf(of('decision').findLast((n) => n.data.kind === 'plan'), of('note').findLast((n) => n.t0 < firstTicket)),
    tickets: of('ticket').map((n) => ticketOf(n, nodesOf(n), merged)).reverse(),
    receipts: of('receipt').map((n) => receiptOf(n, nodesOf(n))).reverse(),
    slots: [...new Map(of('slot').flatMap((n) => (n.agent ? [[n.agent, { agent: n.agent, label: n.label ?? n.agent }] as const] : []))).values()],
    wisdom: records(root?.data.wisdom).flatMap((w) => {
      const [id, line, evidence] = [text(w.id), text(w.text), text(w.evidence)]
      return id && line ? [{ id, text: line, evidence: evidence ?? '' }] : []
    }),
    day: root ? { state: root.state, t0: root.t0, t: root.t } : null,
  }
}
