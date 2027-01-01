// The AI Trader's events, read into what its page shows. Core writes them as Mind lines; a line that moves data
// between two parts of the desk names them in `data.flow`. Anything this page does not know is left out, never thrown on.

import { agentName } from '../agent/describe.ts'
import { mergeLines, type MindData, type MindLine, type MindNode, type MindNodes, type MindState } from '../agent/mind/events.ts'

export const NODES = [
  { id: 'src_nse', label: 'NSE', column: 0 },
  { id: 'src_news', label: 'News', column: 0 },
  { id: 'src_prices', label: 'Market prices', column: 0 },
  { id: 'src_world', label: 'Global markets', column: 0 },
  { id: 'desk_premarket', label: 'Pre-market', column: 1 },
  { id: 'desk_news', label: 'News reader', column: 1 },
  { id: 'desk_market', label: 'Market reader', column: 1 },
  { id: 'desk_positions', label: 'Positions', column: 1 },
  { id: 'desk_risk', label: 'Risk monitor', column: 1 },
  { id: 'p_edge', label: 'Morning Edge', column: 2 },
  { id: 'p_research', label: 'Research Desk', column: 2 },
  { id: 'p_strategy', label: 'Strategy Builder', column: 2 },
  { id: 'p_tradecheck', label: 'Trade review', column: 2 },
  { id: 'p_alerts', label: 'Alerts', column: 2 },
  { id: 'trader', label: 'AI Trader', column: 3 },
  { id: 'gate', label: 'Risk check', column: 4 },
  { id: 'engine', label: 'Paper execution', column: 4 },
  { id: 'evidence', label: 'Evidence', column: 5 },
] as const satisfies readonly { id: string; label: string; column: 0 | 1 | 2 | 3 | 4 | 5 }[]

export type NodeId = (typeof NODES)[number]['id']

const STAGES = new Set(['plan', 'desk', 'report', 'receipt', 'decision', 'ticket', 'gate', 'order', 'fill', 'score', 'note', 'slot'])
const NODE_IDS: ReadonlySet<string> = new Set(NODES.map((n) => n.id))
const LABEL = new Map<string, string>(NODES.map((n) => [n.id, n.label]))
const isNode = (v: unknown): v is NodeId => typeof v === 'string' && NODE_IDS.has(v)

export type Flow = { from: NodeId; to: NodeId; t: number; label: string; failed: boolean }
export type NodeActivity = { count: number; lastT: number | null }

/** One decision, written by core once per slot: the card shows the main slot's line, or the first. */
export type TicketView = {
  id: string
  t: number
  /** Core's id for the decision, without the slot it was written for. */
  ticketId?: string
  /** The slot whose line the card shows. */
  slot?: string
  /** How many slots the decision was written for. */
  slots: number
  part?: string
  action?: string
  symbol?: string
  what?: string
  /** Core's reasons. One that names another step reads as that step's label, and one that names a receipt links to it. */
  why: { text: string; receipt?: string }[]
  expect?: string
  wrongIf?: string
  sizeReason?: string
  /** A share, 0 to 1, of the shown slot's daily sleeve loss limit, or core's own words for it. */
  riskUsed?: number | string
  deviation?: string
  /** The gate's refusal, the score after the close, or `Sent` once the gate let it through. */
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

const MAIN_SLOT = 'st-main'
const SLOT_PREFIX = /^st-[a-z0-9-]+:/
const NO_PLAN = 'No plan from the brain today: the plain basket traded.'
// Only reasons worded for the public; any other failure, such as a malformed reply, shows the plain NO_PLAN.
const NO_PLAN_BECAUSE: Record<string, string> = {
  'the calls disagreed': 'No plan today: its three independent calls disagreed, so the plain basket traded.',
  'the brain was late': 'No plan today: the brain was late, so the plain basket traded.',
  "the day's brain budget is spent": "No plan today: the day's brain budget was spent, so the plain basket traded.",
}
// Core's desk reports are cited by ids like `news:INFY`, named after the desk that wrote them.
const DESK_REPORT = /^(premarket|news|market|positions|risk):/

/** The plan from core's latest plan decision; a decision that failed means the plain basket traded. */
function planOf(decision: MindNode | undefined): SeniorState['plan'] {
  if (decision?.state === 'failed') {
    const reason = /no decision, (.+)$/.exec(decision.label ?? '')?.[1] ?? ''
    return { multiplier: null, vetoes: [], sleeve: [], note: NO_PLAN_BECAUSE[reason] ?? NO_PLAN }
  }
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
    note: text(data.note) ?? null,
  }
}

/** A reason core cited: a step's label, linked when it is a receipt; a desk report by its desk; else as written. */
function citation(entry: string, steps: MindNodes): TicketView['why'][number] {
  const cited = steps.get(entry)
  if (cited) return { text: cited.label ?? entry, ...(cited.stage === 'receipt' && { receipt: entry }) }
  const desk = DESK_REPORT.exec(entry)?.[1]
  return desk ? { text: `${LABEL.get(`desk_${desk}`)} report` } : { text: entry }
}

function resultOf(gate: MindNode | undefined, score: MindNode | undefined): string | undefined {
  if (gate?.state === 'failed') return `Refused: ${text(gate.data.result) ?? gate.label ?? ''}`
  if (score) return score.label
  return gate ? 'Sent' : undefined
}

type Answers = { gates: ReadonlyMap<string, MindNode>; scores: ReadonlyMap<string, MindNode> }

function ticketOf(lines: MindNode[], nodes: NodeId[], steps: MindNodes, answers: Answers): TicketView {
  const n = lines.find((line) => line.agent === MAIN_SLOT) ?? lines[0]
  const d = n.data
  const risk = d.riskUsed
  const full = text(d.ticketId)
  return {
    id: n.id,
    t: n.t0,
    ticketId: full?.replace(SLOT_PREFIX, ''),
    slot: n.agent ?? undefined,
    slots: lines.length,
    part: text(d.part),
    action: text(d.action),
    symbol: text(d.symbol),
    what: text(d.what),
    why: texts(d.why).map((entry) => citation(entry, steps)),
    expect: text(d.expect),
    wrongIf: text(d.wrongIf),
    sizeReason: text(d.sizeReason),
    riskUsed: num(risk) ?? text(risk),
    deviation: text(d.deviation),
    result: full === undefined ? undefined : resultOf(answers.gates.get(full), answers.scores.get(full)),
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
    // A line core wrote twice, as a retried write can, moves data once; a step can still close in the millisecond it opened.
    const key = `${line.id}|${line.t}|${line.state ?? ''}`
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
  const byTicket = (stage: string) => new Map(of(stage).flatMap((n) => (text(n.data.ticketId) ? [[n.data.ticketId as string, n] as const] : [])))
  const answers = { gates: byTicket('gate'), scores: byTicket('score') }
  const decisions = new Map<string, MindNode[]>()
  for (const n of of('ticket')) {
    const key = text(n.data.ticketId)?.replace(SLOT_PREFIX, '') ?? n.id
    decisions.set(key, [...(decisions.get(key) ?? []), n])
  }
  return {
    nodes,
    flows,
    plan: planOf(of('decision').findLast((n) => n.data.kind === 'plan')),
    tickets: [...decisions.values()].map((lines) => ticketOf(lines, [...new Set(lines.flatMap(nodesOf))], merged, answers)).reverse(),
    receipts: of('receipt').map((n) => receiptOf(n, nodesOf(n))).reverse(),
    slots: [...new Map(of('slot').flatMap((n) => (n.agent ? [[n.agent, { agent: n.agent, label: agentName(n.label ?? n.agent) }] as const] : []))).values()],
    wisdom: records(root?.data.wisdom).flatMap((w) => {
      const [id, line, evidence] = [text(w.id), text(w.text), text(w.evidence)]
      return id && line ? [{ id, text: line, evidence: evidence ?? '' }] : []
    }),
    day: root ? { state: root.state, t0: root.t0, t: root.t } : null,
  }
}
