import { describe, expect, test } from 'vitest'
import sample from '../../../mock/fixtures/agent-events-2026-10-30.ndjson?raw'
import { mergeLines, parseLine, type MindLine } from './events.ts'
import { layoutMind } from './layout.ts'
import { boxPnl, buildTree, dayPnl, handOff, orderTally, stageName, story } from './tree.ts'

// The real replay of Friday 30 Oct 2026 through core's agents: 8 agents, every order refused because it ran at night.
const SAMPLE = sample
  .trim()
  .split('\n')
  .map((line) => parseLine(JSON.parse(line))!)
const tree = buildTree(mergeLines(new Map(), SAMPLE))
const main = tree.agents[0]

describe('the short screen', () => {
  const plan = SAMPLE.find((l) => l.stage === 'plan')!
  const barred = { EMUDHRA: 'under short-term ASM stage 1', DCMSRIND: 'trades in the BE series, not EQ', TTML: 'under short-term ASM stage 1' }
  const screen = [
    parseLine({ t: plan.t + 1, id: 'screen-1', parent: plan.id, agent: null, stage: 'tradability', state: 'running', label: "Checking the shorts' price bands and surveillance stages" })!,
    parseLine({ t: plan.t + 2, id: 'screen-1', state: 'done', detail: "NSE's lists of 02 Nov; 3 of 25 likely laggards left out", data: { barred } })!,
  ]
  const screened = buildTree(mergeLines(new Map(), [...SAMPLE, ...screen]))

  test('sits between the F&O bans and the turnover, named for what it does', () => {
    expect(screened.inputs.map((n) => n.stage)).toEqual(['edge', 'prices', 'bans', 'tradability', 'turnover'])
    expect(stageName('tradability')).toBe('Short screen')
  })

  test('hands on how many shorts it barred', () => {
    expect(handOff(screened.inputs[3])).toBe('3 shorts barred')
  })
})

describe('a basket traded with leverage', () => {
  test('hands on its positions and the money traded as a multiple of its own', () => {
    const node = { ...main.steps.find((st) => st.stage === 'basket')!.node }
    node.data = { ...node.data, capital: 1_000_000, leverage: 5, exposure: 4_849_826 }
    expect(handOff(node)).toBe('24 positions for ₹48,49,826 (5x ₹10,00,000)')
  })
})

describe('buildTree on a real session', () => {
  test('the plan at the root, the four inputs in order and the eight agents as they started', () => {
    expect(SAMPLE).toHaveLength(231)
    expect(tree.plan?.label).toBe('Morning plan for 30 Oct 2026')
    expect(tree.plan?.detail).toBe('8 of 8 agents traded')
    expect(tree.inputs.map((n) => n.stage)).toEqual(['edge', 'prices', 'bans', 'turnover'])
    expect(tree.agents.map((b) => b.node.agent)).toEqual(['main', 'inr-10000', 'inr-15000', 'inr-25000', 'inr-50000', 'inr-100000', 'inr-250000', 'inr-500000'])
  })

  test("each agent's steps in order with its orders as leaves", () => {
    expect(main.steps.map((s) => s.stage)).toEqual(['account', 'sizing', 'checks', 'basket', 'orders', 'seal'])
    expect(main.orders).toHaveLength(24)
    expect(main.orders[0].label).toBe('Buy 36 CIPLA')
    expect(tree.agents.reduce((sum, b) => sum + b.orders.length, 0)).toBe(149)
    expect(orderTally(main)).toEqual({ planned: 24, sent: 0, refused: 24, placed: 24 })
  })

  test('the numbers each step hands on come from its data', () => {
    const [edge, prices, bans] = tree.inputs
    const step = (stage: string) => main.steps.find((s) => s.stage === stage)!.node
    expect(handOff(edge)).toBe('500 ranked → 50 picks')
    expect(handOff(prices)).toBe('50 of 50 priced')
    expect(handOff(bans)).toBe('0 banned')
    expect(handOff(tree.inputs[3])).toBeUndefined()
    expect(handOff(main.node)).toBe('₹10,00,000')
    expect(handOff(step('account'))).toBe('equity ₹10,00,000')
    expect(handOff(step('sizing'))).toBe('100% of equity')
    expect(handOff(step('checks'))).toBe('no problems')
    expect(handOff(step('basket'))).toBe('24 orders for ₹10,00,000')
    expect(handOff(step('orders'), main)).toBe('0 sent, 24 refused')
    expect(handOff(step('seal'))).toBeUndefined()
  })

  test('the story of the session, for all agents and for one', () => {
    expect(story(tree)).toEqual(['500 ranked', '50 picks', '8 agents', '149 orders', '0 sent, 149 refused'])
    expect(story(tree, main)).toEqual(['500 ranked', '50 picks', '24 orders for ₹10,00,000', '0 sent, 24 refused'])
  })

  test('a tree mid-growth shows only what has been written', () => {
    const early = buildTree(mergeLines(new Map(), SAMPLE.slice(0, 14)))
    expect(early.inputs.map((n) => n.state)).toEqual(['done', 'done', 'done', 'done'])
    expect(early.agents).toHaveLength(1)
    expect(early.agents[0].steps.map((s) => s.stage)).toEqual(['account', 'sizing', 'checks', 'basket'])
    expect(story(early)).toEqual(['500 ranked', '50 picks', '1 agent'])
    expect(buildTree(mergeLines(new Map(), SAMPLE.slice(0, 0)))).toEqual({ inputs: [], agents: [] })
  })
})

describe('through the day', () => {
  const day: MindLine[] = [
    { t: 10, id: 'w1', parent: main.node.id, agent: 'main', stage: 'watch', state: 'done', label: 'Watching its day', data: { dayPnl: 1200.5 } },
    { t: 20, id: 'w2', parent: main.node.id, agent: 'main', stage: 'watch', state: 'done', label: 'Watching its day', data: { dayPnl: -800 } },
    { t: 30, id: 'c1', parent: main.node.id, agent: 'main', stage: 'close', state: 'done', label: 'Closed its day', data: { dayPnl: -1383.41, charges: 921.55, fills: 48 } },
  ]
  const later = buildTree(mergeLines(new Map(), [...SAMPLE, ...day])).agents[0]

  test('watch notes are one step whose latest note speaks, and the close comes last', () => {
    expect(later.steps.map((s) => s.stage)).toEqual(['account', 'sizing', 'checks', 'basket', 'orders', 'seal', 'watch', 'close'])
    const watch = later.steps.find((s) => s.stage === 'watch')!
    expect(watch.notes.map((n) => n.id)).toEqual(['w1', 'w2'])
    expect(handOff(watch.node)).toBe('day P&L -₹800')
    expect(dayPnl(later)).toBe(-1383.41)
    expect(handOff(later.steps.at(-1)!.node)).toBe('day P&L -₹1,383')
  })

  test("with its agent, the day's P&L also reads as a share of the agent's own money", () => {
    const watch = later.steps.find((s) => s.stage === 'watch')!
    expect(later.node.data.capital).toBe(1_000_000)
    expect(handOff(watch.node, later)).toBe('day P&L -₹800 (-0.08%)')
    expect(story(tree, later).at(-1)).toBe('day P&L -₹1,383 (-0.14%)')
    expect(boxPnl(-1383.41, 1_000_000)).toBe('-₹1,383 · -0.14%')
    expect(boxPnl(-1383.41)).toBe('-₹1,383')
  })

  test('an agent running as its own process stands at the top level and joins the agents', () => {
    const fno: MindLine[] = [
      { t: 40, id: 'f-1', parent: null, agent: 'fno', stage: 'agent', state: 'running', label: 'F&O agent (shadow): Nifty weekly iron condors' },
      { t: 41, id: 'f-2', parent: 'f-1', agent: 'fno', stage: 'setup', state: 'done', label: 'Set up the session' },
      { t: 42, id: 'f-3', parent: 'f-1', agent: 'fno', stage: 'skip', state: 'done', label: 'No new condor' },
    ]
    const both = buildTree(mergeLines(new Map(), [...SAMPLE, ...fno]))
    expect(both.agents).toHaveLength(tree.agents.length + 1)
    expect(both.agents.at(-1)!.node.agent).toBe('fno')
    expect(both.agents.at(-1)!.steps.map((s) => s.stage)).toEqual(['setup', 'skip'])
  })

  test('a restarted session shows its latest plan', () => {
    const again = buildTree(mergeLines(new Map(), [...SAMPLE, { t: 99, id: 'b-1', parent: null, agent: null, stage: 'plan', state: 'running', label: 'Morning plan for 30 Oct 2026' }]))
    expect(again.plan?.id).toBe('b-1')
    expect(again.agents).toEqual([])
  })
})

describe('layoutMind', () => {
  test('all agents: one column each, every order inside its orders step', () => {
    const layout = layoutMind(tree, undefined, false)
    expect(layout.compact).toBe(true)
    expect(layout.boxes.filter((b) => b.kind === 'agent')).toHaveLength(8)
    expect(layout.boxes.filter((b) => b.kind === 'leaf')).toHaveLength(0)
    const ordersStep = layout.boxes.find((b) => b.branch === main && b.step?.stage === 'orders')!
    expect(main.orders.every((o) => layout.boxOf.get(o.id) === ordersStep.id)).toBe(true)
    expect(layout.links.filter((l) => l.to === tree.plan!.id)).toHaveLength(4)
  })

  test('one agent: its orders as leaves, buys on the left and short sells on the right', () => {
    const layout = layoutMind(tree, 'main', false)
    const ordersStep = layout.boxes.find((b) => b.step?.stage === 'orders')!
    const leaves = layout.boxes.filter((b) => b.kind === 'leaf')
    expect(leaves).toHaveLength(24)
    expect(leaves.filter((b) => b.x < ordersStep.x).every((b) => b.node.data.side === 'buy')).toBe(true)
    expect(leaves.filter((b) => b.x > ordersStep.x).every((b) => b.node.data.side === 'sell')).toBe(true)
    expect(layout.links.find((l) => l.to === ordersStep.id)?.label).toBe('24 orders for ₹10,00,000')
    expect(layout.boxes.some((b) => b.kind === 'agent' && b.node.agent !== 'main')).toBe(false)
  })

  test('an agent not started yet is shown with all the others', () => {
    expect(layoutMind(buildTree(mergeLines(new Map(), SAMPLE.slice(0, 14))), 'inr-10000', true).compact).toBe(true)
  })
})
