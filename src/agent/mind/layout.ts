// Where each step of the tree sits. All agents: the inputs feed the plan, which branches to one column per agent, its
// steps strung down the column like stations on a line and its orders as dots. One agent: bigger cards with the
// numbers each step hands on written on the links, and the orders as leaves: buys to the left, short sells to the right.

import type { MindNode } from './events.ts'
import { handOff, INPUTS, STEPS, type Branch, type MindTree, type Step } from './tree.ts'

export type BoxKind = 'plan' | 'input' | 'agent' | 'step' | 'leaf'

export type Box = {
  id: string
  kind: BoxKind
  node: MindNode
  x: number
  y: number
  w: number
  h: number
  /** Order of arrival on the first reveal, by depth in the tree. */
  depth: number
  branch?: Branch
  step?: Step
}

export type Link = { id: string; from: string; to: string; d: string; label?: string; lx?: number; ly?: number }

export type Layout = { width: number; height: number; compact: boolean; boxes: Box[]; links: Link[]; boxOf: Map<string, string> }

const ALL = { col: 172, gap: 12, inW: 184, inH: 74, inGap: 12, planW: 320, planH: 80, agentH: 80, stepH: 42, stepGap: 8, dot: 11 }
const DOTS_PER_ROW = 12
const ONE = { cardW: 300, cardH: 80, gap: 40, inH: 74, inGap: 12, leafW: 210, leafH: 30, leafGap: 6, trunk: 26, planH: 80, agentH: 80 }
const NARROW = { cardW: 196, leafW: 168, trunk: 22, inH: 74 }
const ROW_GAP = 52

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const my = (y1 + y2) / 2
  return `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`
}

const stepId = (step: Step) => step.notes[0].id

const rank = (stage: string) => {
  const i = (STEPS as readonly string[]).indexOf(stage)
  return i === -1 ? STEPS.length : i
}

export const dotRows = (orders: number) => Math.ceil(orders / DOTS_PER_ROW)

/** The dot for the i-th order inside a compact orders step, relative to the step's box. */
export const dotAt = (i: number) => ({ x: 32 + (i % DOTS_PER_ROW) * ALL.dot, y: 40 + Math.floor(i / DOTS_PER_ROW) * ALL.dot })

/** The four shared inputs in a row, each feeding the plan below it. */
function inputsAndPlan(tree: MindTree, width: number, inW: number, inH: number, plan: { x: number; w: number; h: number }, boxes: Box[], links: Link[]) {
  const rowW = INPUTS.length * inW + (INPUTS.length - 1) * ALL.inGap
  const planY = inH + ROW_GAP - 8
  const node = tree.plan!
  const planBox: Box = { id: node.id, kind: 'plan', node, x: plan.x, y: planY, w: plan.w, h: plan.h, depth: 1 }
  for (const input of tree.inputs) {
    const slot = (INPUTS as readonly string[]).indexOf(input.stage!)
    const x = (width - rowW) / 2 + slot * (inW + ALL.inGap)
    boxes.push({ id: input.id, kind: 'input', node: input, x, y: 0, w: inW, h: inH, depth: 0 })
    const tx = plan.x + plan.w / 2 + (slot - (INPUTS.length - 1) / 2) * Math.min(36, plan.w / 8)
    links.push({ id: `${input.id}>${node.id}`, from: input.id, to: node.id, d: curve(x + inW / 2, inH, tx, planY) })
  }
  boxes.push(planBox)
  return planBox
}

function layoutAll(tree: MindTree): Layout {
  const boxes: Box[] = []
  const links: Link[] = []
  const boxOf = new Map<string, string>()
  const cols = Math.max(1, tree.agents.length)
  const colsW = cols * ALL.col + (cols - 1) * ALL.gap
  const width = Math.max(colsW, INPUTS.length * ALL.inW + (INPUTS.length - 1) * ALL.inGap)
  const plan = inputsAndPlan(tree, width, ALL.inW, ALL.inH, { x: (width - ALL.planW) / 2, w: ALL.planW, h: ALL.planH }, boxes, links)
  const agentY = plan.y + plan.h + ROW_GAP + 4
  const stepsY = agentY + ALL.agentH + 18

  const slots: string[] = []
  const slotH = new Map<string, number>()
  for (const branch of tree.agents) {
    for (const step of branch.steps) {
      if (!slots.includes(step.stage)) slots.push(step.stage)
      const h = step.stage === 'orders' ? ALL.stepH + dotRows(branch.orders.length) * ALL.dot + 2 : step.stage === 'watch' && step.notes.length > 1 ? ALL.stepH + 14 : ALL.stepH
      slotH.set(step.stage, Math.max(slotH.get(step.stage) ?? 0, h))
    }
  }
  slots.sort((a, b) => rank(a) - rank(b))
  const slotY = new Map<string, number>()
  let y = stepsY
  for (const stage of slots) {
    slotY.set(stage, y)
    y += slotH.get(stage)! + ALL.stepGap
  }

  const offset = (width - colsW) / 2
  tree.agents.forEach((branch, i) => {
    const x = offset + i * (ALL.col + ALL.gap)
    const agent = branch.node
    boxes.push({ id: agent.id, kind: 'agent', node: agent, x, y: agentY, w: ALL.col, h: ALL.agentH, depth: 2, branch })
    const fan = (i - (cols - 1) / 2) * Math.min(22, (ALL.planW - 40) / cols)
    links.push({ id: `${plan.id}>${agent.id}`, from: plan.id, to: agent.id, d: curve(width / 2 + fan, plan.y + plan.h, x + ALL.col / 2, agentY) })
    const spine = x + 16
    let from = { id: agent.id, y: agentY + ALL.agentH }
    branch.steps.forEach((step, k) => {
      const id = stepId(step)
      const top = slotY.get(step.stage)!
      boxes.push({ id, kind: 'step', node: step.node, x, y: top, w: ALL.col, h: slotH.get(step.stage)!, depth: 3 + k, branch, step })
      for (const note of step.notes) boxOf.set(note.id, id)
      links.push({ id: `${from.id}>${id}`, from: from.id, to: id, d: `M ${spine} ${from.y} V ${top + 14}` })
      from = { id, y: top + 14 }
      if (step.stage === 'orders') for (const order of branch.orders) boxOf.set(order.id, id)
    })
  })
  return { width, height: y, compact: true, boxes, links, boxOf }
}

function layoutOne(tree: MindTree, branch: Branch, narrow: boolean): Layout {
  const boxes: Box[] = []
  const links: Link[] = []
  const boxOf = new Map<string, string>()
  const cardW = narrow ? NARROW.cardW : ONE.cardW
  const leafW = narrow ? NARROW.leafW : ONE.leafW
  const trunk = narrow ? NARROW.trunk : ONE.trunk
  const width = narrow ? cardW + trunk * 2 + leafW : cardW + 2 * (trunk * 2 + leafW)
  const chainX = narrow ? 0 : (width - cardW) / 2
  const cx = chainX + cardW / 2
  const inW = (width - (INPUTS.length - 1) * ALL.inGap) / INPUTS.length
  const plan = inputsAndPlan(tree, width, inW, narrow ? NARROW.inH : ONE.inH, { x: chainX, w: cardW, h: ONE.planH }, boxes, links)

  const agent = branch.node
  const agentY = plan.y + plan.h + ONE.gap
  boxes.push({ id: agent.id, kind: 'agent', node: agent, x: chainX, y: agentY, w: cardW, h: ONE.agentH, depth: 2, branch })
  links.push({ id: `${plan.id}>${agent.id}`, from: plan.id, to: agent.id, d: `M ${plan.x + cardW / 2} ${plan.y + plan.h} V ${agentY}`, label: handOff(agent), lx: cx + 10, ly: agentY - ONE.gap / 2 })

  let y = agentY + ONE.agentH + ONE.gap
  let from: { id: string; bottom: number; label?: string } = { id: agent.id, bottom: agentY + ONE.agentH }
  let leavesTop = 0
  branch.steps.forEach((step, k) => {
    const id = stepId(step)
    boxes.push({ id, kind: 'step', node: step.node, x: chainX, y, w: cardW, h: ONE.cardH, depth: 3 + k, branch, step })
    for (const note of step.notes) boxOf.set(note.id, id)
    links.push({ id: `${from.id}>${id}`, from: from.id, to: id, d: `M ${cx} ${from.bottom} V ${y}`, label: from.label, lx: cx + 10, ly: y - ONE.gap / 2 })
    if (step.stage === 'orders') leavesTop = y
    from = { id, bottom: y + ONE.cardH, label: handOff(step.node, branch) }
    y += ONE.cardH + ONE.gap
  })

  const ordersStep = boxes.find((b) => b.step?.stage === 'orders')
  let bottom = y - ONE.gap
  if (ordersStep) {
    const sides = narrow ? [branch.orders] : [branch.orders.filter((o) => o.data.side !== 'sell'), branch.orders.filter((o) => o.data.side === 'sell')]
    sides.forEach((orders, s) => {
      const left = !narrow && s === 0
      const trunkX = left ? chainX - trunk : chainX + cardW + trunk
      const leafX = left ? trunkX - trunk - leafW : trunkX + trunk
      const startX = left ? chainX : chainX + cardW
      orders.forEach((order, i) => {
        const top = leavesTop + i * (ONE.leafH + ONE.leafGap)
        const ly = top + ONE.leafH / 2
        boxes.push({ id: order.id, kind: 'leaf', node: order, x: leafX, y: top, w: leafW, h: ONE.leafH, depth: ordersStep.depth + 1 + i * 0.05, branch })
        boxOf.set(order.id, order.id)
        const endX = left ? leafX + leafW : leafX
        links.push({ id: `${ordersStep.id}>${order.id}`, from: ordersStep.id, to: order.id, d: `M ${startX} ${leavesTop + 22} H ${trunkX} V ${ly} H ${endX}` })
        bottom = Math.max(bottom, top + ONE.leafH)
      })
    })
  }
  return { width, height: bottom, compact: false, boxes, links, boxOf }
}

/** The tree's boxes and links for every agent at once, or for the one whose agent node is `focus`. */
export function layoutMind(tree: MindTree, focus: string | undefined, narrow: boolean): Layout {
  if (tree.plan === undefined) return { width: 0, height: 0, compact: true, boxes: [], links: [], boxOf: new Map() }
  const branch = focus === undefined ? undefined : tree.agents.find((b) => b.node.agent === focus)
  const layout = branch ? layoutOne(tree, branch, narrow) : layoutAll(tree)
  for (const box of layout.boxes) if (!layout.boxOf.has(box.id)) layout.boxOf.set(box.id, box.id)
  return layout
}
