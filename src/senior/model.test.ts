import { describe, expect, test } from 'vitest'
import type { MindLine } from '../agent/mind/events.ts'
import { NODES, seniorState } from './model.ts'

const T = Date.parse('2026-11-11T08:40:00+05:30')
const root: MindLine = {
  t: T,
  id: 'sr-1',
  parent: null,
  agent: 'senior',
  stage: 'plan',
  state: 'running',
  label: 'Senior Trader plan for 11 Nov 2026',
  data: {
    wisdom: [
      { id: 'auction', text: 'The edge is paid at the auction price. Entries after 09:16 keep about 30% of it', evidence: 'T8' },
      { id: 'broken' },
    ],
    compliance: "PolarBear's AI, paper trading. Not investment advice.",
  },
}
const slot: MindLine = { t: T + 1, id: 'sr-2', parent: 'sr-1', agent: 'st-main', stage: 'slot', state: 'running', label: 'Senior Trader ₹10 lakh' }
const flow = (id: string, t: number, stage: string, from: string, to: string, extra: Partial<MindLine> = {}): MindLine => ({
  t: T + t,
  id,
  parent: 'sr-1',
  agent: 'senior',
  stage,
  state: 'done',
  label: `${from} to ${to}`,
  ...extra,
  data: { ...extra.data, flow: { from, to } },
})

describe('seniorState', () => {
  test('empty input gives empty state', () => {
    const state = seniorState([])
    expect(Object.keys(state.nodes)).toEqual(NODES.map((n) => n.id))
    expect(Object.values(state.nodes).every((n) => n.count === 0 && n.lastT === null)).toBe(true)
    expect(state).toMatchObject({ flows: [], tickets: [], receipts: [], slots: [], wisdom: [], day: null })
    expect(state.plan).toEqual({ multiplier: null, vetoes: [], sleeve: [], note: null })
  })

  test('has the 18 nodes of the contract in six columns', () => {
    expect(NODES).toHaveLength(18)
    expect(NODES.filter((n) => n.column === 2).map((n) => n.label)).toEqual(['Morning Edge', 'Research Desk', 'Strategy Builder', 'Trade check', 'Alerts'])
    expect(NODES.find((n) => n.id === 'trader')?.column).toBe(3)
    expect(NODES.filter((n) => n.column === 4).map((n) => n.id)).toEqual(['gate', 'engine'])
  })

  test('counts flows per node', () => {
    const state = seniorState([
      root,
      flow('sr-3', 10, 'desk', 'src_world', 'desk_premarket'),
      flow('sr-4', 20, 'report', 'desk_premarket', 'trader'),
      flow('sr-5', 30, 'receipt', 'trader', 'p_research', { state: 'running' }),
      { t: T + 70, id: 'sr-5', state: 'done', label: 'Yes, the record date is today', data: { flow: { from: 'p_research', to: 'trader' }, ok: true } },
      flow('sr-6', 80, 'decision', 'trader', 'trader'),
    ])
    expect(state.flows.map((f) => `${f.from}>${f.to}`)).toEqual([
      'src_world>desk_premarket', 'desk_premarket>trader', 'trader>p_research', 'p_research>trader', 'trader>trader',
    ])
    expect(state.flows[3]).toMatchObject({ t: T + 70, label: 'Yes, the record date is today' })
    expect(state.nodes.desk_premarket).toEqual({ count: 2, lastT: T + 20 })
    expect(state.nodes.p_research).toEqual({ count: 2, lastT: T + 70 })
    expect(state.nodes.trader).toEqual({ count: 4, lastT: T + 80 })
    expect(state.nodes.src_news).toEqual({ count: 0, lastT: null })
  })

  test('ignores unknown stages and nodes, and lines without a flow', () => {
    const state = seniorState([
      flow('x-1', 1, 'dream', 'src_nse', 'desk_news'),
      flow('x-2', 2, 'desk', 'src_moon', 'desk_news'),
      flow('x-3', 3, 'desk', 'src_nse', 'nowhere'),
      { t: T + 4, id: 'x-4', stage: 'desk', data: { flow: 'src_nse' } },
      { t: T + 5, id: 'x-5', stage: 'ticket', data: { flow: { from: 'trader' } } },
      { t: T + 6, id: 'x-6', stage: 'note', label: 'nothing moved' },
    ])
    expect(state.flows).toEqual([])
    expect(Object.values(state.nodes).every((n) => n.count === 0)).toBe(true)
    expect(state.day).toBeNull()
  })

  test('reads plan, tickets and receipts from data, a ticket citing steps by their ids', () => {
    const state = seniorState([
      root,
      slot,
      flow('sr-7', 100, 'receipt', 'p_edge', 'trader', { data: { product: 'Morning Edge', input: 'edge/2026-11-11.json', output: '25 buys, 25 sells', ms: 12, ok: true } }),
      { t: T + 150, id: 'sr-7b', parent: 'sr-1', stage: 'report', state: 'done', label: 'Edge says buy' },
      flow('sr-8', 200, 'receipt', 'trader', 'p_research', { state: 'running', data: { product: 'Research Desk', input: 'Does the scheme change the stock?' } }),
      { t: T + 260, id: 'sr-8', state: 'done', data: { flow: { from: 'p_research', to: 'trader' }, output: 'Yes', ms: 41_800, ok: true } },
      flow('sr-9', 300, 'decision', 'trader', 'trader', {
        data: {
          tier: 2,
          calls: 3,
          agreed: true,
          costUsd: 0.04,
          kind: 'plan',
          multiplier: 0.9,
          vetoes: [{ symbol: 'KISSHT', reason: 'Scheme record date today', wisdomCheck: 'not a results-day short' }, { reason: 'no symbol' }],
          sleeve: [{ symbol: 'HINDALCO', side: 'buy', rupees: 200_000, why: 'Aluminium up overnight' }],
          note: 'A normal day.',
        },
      }),
      flow('sr-10', 400, 'ticket', 'trader', 'gate', {
        agent: 'st-main',
        data: {
          ticketId: 'st-main:plan-0',
          part: 'sleeve',
          action: 'enter',
          symbol: 'HINDALCO',
          what: 'Buy 40 HINDALCO, about ₹2,00,000',
          why: ['Aluminium up overnight', 'sr-7b', 'sr-8', 'news:HINDALCO'],
          expect: 'Up 0.8% by 15:15, 58%',
          wrongIf: 'Down 1% by 11:00: cover',
          sizeReason: 'Half the per-name cap',
          riskUsed: 0.18,
        },
      }),
      flow('sr-11', 500, 'ticket', 'trader', 'gate', {
        data: { ticketId: 'T-3', part: 'core', action: 'trim', what: 'Trim SKYGOLD by half', why: 'Near its upper band', deviation: 'Against hold: the band lock is the tail' },
      }),
    ])
    expect(state.day).toEqual({ state: 'running', t0: T, t: T })
    expect(state.wisdom).toEqual([{ id: 'auction', text: 'The edge is paid at the auction price. Entries after 09:16 keep about 30% of it', evidence: 'T8' }])
    expect(state.slots).toEqual([{ agent: 'st-main', label: 'Senior Trader ₹10 lakh' }])
    expect(state.plan).toEqual({
      multiplier: 0.9,
      vetoes: [{ symbol: 'KISSHT', reason: 'Scheme record date today' }],
      sleeve: [{ symbol: 'HINDALCO', side: 'buy', rupees: 200_000, why: 'Aluminium up overnight' }],
      note: 'A normal day.',
    })
    expect(state.receipts.map((r) => r.id)).toEqual(['sr-8', 'sr-7'])
    expect(state.receipts[0]).toEqual({
      id: 'sr-8', t: T + 200, product: 'Research Desk', input: 'Does the scheme change the stock?', output: 'Yes', ms: 41_800, ok: true, nodes: ['trader', 'p_research'],
    })
    expect(state.tickets.map((t) => t.id)).toEqual(['sr-11', 'sr-10'])
    expect(state.tickets[1]).toEqual({
      id: 'sr-10',
      t: T + 400,
      ticketId: 'plan-0',
      slot: 'st-main',
      slots: 1,
      part: 'sleeve',
      action: 'enter',
      symbol: 'HINDALCO',
      what: 'Buy 40 HINDALCO, about ₹2,00,000',
      why: [{ text: 'Aluminium up overnight' }, { text: 'Edge says buy' }, { text: 'trader to p_research', receipt: 'sr-8' }, { text: 'News desk report' }],
      expect: 'Up 0.8% by 15:15, 58%',
      wrongIf: 'Down 1% by 11:00: cover',
      sizeReason: 'Half the per-name cap',
      riskUsed: 0.18,
      deviation: undefined,
      result: undefined,
      nodes: ['trader', 'gate'],
    })
    expect(state.tickets[0]).toMatchObject({ why: [{ text: 'Near its upper band' }], deviation: 'Against hold: the band lock is the tail', expect: undefined, riskUsed: undefined })
  })

  test("one card per decision across the slots, with the main slot's line, its gate's answer and its score", () => {
    const SLOTS = ['st-inr-10000', 'st-main', 'st-inr-15000']
    const ticket = (agent: string, i: number, symbol: string, t: number): MindLine =>
      flow(`tk-${symbol}-${i}`, t, 'ticket', 'trader', 'gate', { agent, data: { ticketId: `${agent}:${symbol === 'SKYGOLD' ? 'trim-1' : 'plan-0'}`, part: symbol === 'SKYGOLD' ? 'core' : 'sleeve', action: 'enter', symbol, riskUsed: agent === 'st-main' ? 0.25 : 0.4 } })
    const gate = (agent: string, i: number, symbol: string, t: number, refused?: string): MindLine =>
      flow(`gt-${symbol}-${i}`, t, 'gate', 'gate', 'gate', { agent, state: refused ? 'failed' : 'done', label: refused ?? 'allowed', data: { ticketId: `${agent}:${symbol === 'SKYGOLD' ? 'trim-1' : 'plan-0'}`, result: refused ?? 'allowed' } })
    const lines = [
      root,
      ...SLOTS.map((agent, i) => ticket(agent, i, 'HINDALCO', 10 + i)),
      ...SLOTS.map((agent, i) => gate(agent, i, 'HINDALCO', 20 + i, agent === 'st-main' ? undefined : 'the sleeve is closed')),
      ...SLOTS.map((agent, i) => ticket(agent, i, 'SKYGOLD', 30 + i)),
      ...SLOTS.map((agent, i) => gate(agent, i, 'SKYGOLD', 40 + i, agent === 'st-main' ? 'past 15:10 the square-off closes the book' : undefined)),
      flow('sc-1', 90, 'score', 'engine', 'evidence', { agent: 'st-main', label: 'enter HINDALCO: +12 bps by 15:15', data: { ticketId: 'st-main:plan-0', bps: 12, rupees: 240 } }),
    ]
    const state = seniorState(lines)
    expect(state.tickets.map((t) => [t.ticketId, t.symbol, t.slot, t.slots, t.riskUsed, t.result])).toEqual([
      ['trim-1', 'SKYGOLD', 'st-main', 3, 0.25, 'Refused: past 15:10 the square-off closes the book'],
      ['plan-0', 'HINDALCO', 'st-main', 3, 0.25, 'enter HINDALCO: +12 bps by 15:15'],
    ])
    const sent = seniorState(lines.slice(0, -1)).tickets[1]
    expect(sent.result, "the gate let the main slot's ticket through and it is not scored yet").toBe('Sent')
    expect(seniorState(lines.slice(0, 4)).tickets[0].result, 'no answer from the gate yet').toBeUndefined()
  })

  test("a plan decision that failed says the plain basket traded, whatever notes came first", () => {
    const note: MindLine = { t: T + 5, id: 'sr-20', parent: 'sr-1', stage: 'note', state: 'done', label: 'Note', detail: 'entry window closed' }
    const failed = flow('sr-23', 8, 'decision', 'trader', 'trader', { state: 'failed', label: 'plan: no decision, the brain was late', data: { kind: 'plan', tier: 2, calls: 3, agreed: false } })
    expect(seniorState([root, note, failed]).plan).toEqual({ multiplier: null, vetoes: [], sleeve: [], note: 'No plan today: the brain was late, so the plain basket traded.' })
    const disagreed = flow('sr-25', 8, 'decision', 'trader', 'trader', { state: 'failed', label: 'plan: no decision, the calls disagreed', data: { kind: 'plan' } })
    expect(seniorState([root, disagreed]).plan.note).toBe('No plan today: its three independent calls disagreed, so the plain basket traded.')
    const malformed = flow('sr-26', 8, 'decision', 'trader', 'trader', { state: 'failed', label: 'plan: no decision, no submit_plan call', data: { kind: 'plan' } })
    expect(seniorState([root, malformed]).plan.note, 'an internal reason is never shown').toBe('No plan from the brain today: the plain basket traded.')
    expect(seniorState([root, note]).plan.note, 'a note is never taken for the plan').toBeNull()
    const planned = seniorState([root, failed, flow('sr-24', 9, 'decision', 'trader', 'trader', { data: { kind: 'plan', multiplier: 1, note: 'Full size.' } })])
    expect(planned.plan).toMatchObject({ multiplier: 1, note: 'Full size.' })
  })

  test('the plan comes from the plan decision, never from the root', () => {
    expect(seniorState([root, { t: T + 6, id: 'sr-1', state: 'done', data: { multiplier: 1, note: 'Full size.' } }]).plan).toEqual({ multiplier: null, vetoes: [], sleeve: [], note: null })
  })

  test('after a restart the day is the last root, and each slot is listed once', () => {
    const again: MindLine = { ...root, t: T + 600_000, id: 'sr-50', data: { wisdom: [{ id: 'hold', text: 'Holding to the close has beaten every stop', evidence: 'T9' }] } }
    const state = seniorState([root, slot, again, { ...slot, t: T + 600_001, id: 'sr-51', parent: 'sr-50' }, { t: T + 900_000, id: 'sr-50', state: 'done' }])
    expect(state.day).toEqual({ state: 'done', t0: T + 600_000, t: T + 900_000 })
    expect(state.wisdom.map((w) => w.id)).toEqual(['hold'])
    expect(state.slots).toEqual([{ agent: 'st-main', label: 'Senior Trader ₹10 lakh' }])
  })

  test('a line seen twice moves data once, but a receipt closed in the millisecond it opened moves data both ways', () => {
    const line = flow('sr-3', 10, 'desk', 'src_world', 'desk_premarket')
    const state = seniorState([root, line, line])
    expect(state.flows).toHaveLength(1)
    expect(state.nodes.src_world.count).toBe(1)
    const opened = flow('sr-4', 20, 'receipt', 'trader', 'p_research', { state: 'running', data: { product: 'Research Desk' } })
    const closed: MindLine = { t: T + 20, id: 'sr-4', state: 'done', data: { flow: { from: 'p_research', to: 'trader' }, ok: true } }
    expect(seniorState([root, opened, closed]).flows.map((f) => `${f.from}>${f.to}`)).toEqual(['trader>p_research', 'p_research>trader'])
  })
})
