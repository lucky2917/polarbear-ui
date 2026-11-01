import { describe, expect, it } from 'vitest'
import type { Analysis, Pipeline } from '../data/contract.ts'
import { barWidth } from './EdgeLadder.tsx'
import { lengthOf, pointOn } from './Pipeline.tsx'
import { activity, formatBound, rateBetween } from './pipeline.ts'
import { coneGeometry } from './Think.tsx'
import { MODEL_CARDS, RUNS_ON } from './facts.ts'
import { architecture } from './Models.tsx'

const reading = (t: number, inputs: number): Pipeline => ({
  t,
  inputs,
  clients: 1,
  tick: { count: inputs },
  order: { count: 0 },
  feedLag: { count: 0 },
  flush: { count: 0 },
  ledger: { count: 0 },
  core: { running: false },
})

describe('pipeline readings', () => {
  it('turns two readings into a rate and refuses one across a restart', () => {
    expect(rateBetween(reading(1_000, 100), reading(2_000, 2_100), (p) => p.inputs)).toBe(2_000)
    expect(rateBetween(undefined, reading(2_000, 2_100), (p) => p.inputs)).toBeUndefined()
    expect(rateBetween(reading(1_000, 5_000), reading(2_000, 10), (p) => p.inputs)).toBeUndefined()
  })

  it('shows bucket bounds in the unit that reads best', () => {
    expect(formatBound(512)).toBe('≤ 512 ns')
    expect(formatBound(4_096)).toBe('≤ 4.1 µs')
    expect(formatBound(524_288)).toBe('≤ 524 µs')
    expect(formatBound(67_108_864)).toBe('≤ 67 ms')
    expect(formatBound(undefined)).toBe('—')
  })

  it('lights an edge only when something flows', () => {
    expect(activity(0)).toBe(0)
    expect(activity(undefined)).toBe(0)
    expect(activity(1)).toBeGreaterThan(0)
    expect(activity(1e6)).toBe(1)
  })
})

describe('diagram curves', () => {
  const curve = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }] as const
  it('runs from the first point to the last', () => {
    expect(pointOn([...curve], 0)).toEqual({ x: 0, y: 0 })
    expect(pointOn([...curve], 1)).toEqual({ x: 100, y: 0 })
    expect(lengthOf([...curve])).toBeCloseTo(100, 5)
  })
})

describe('the forecast cone', () => {
  const bars = [100_000, 101_000, 100_500].map((c, i) => ({ t: i * 300_000, o: c, h: c + 200, l: c - 200, c, v: 1 }))
  const analysis: Analysis = {
    symbol: 'X',
    status: 'ok',
    price: 100_500,
    horizons: [
      { minutes: 60, lowPct: -2, medianPct: 0, highPct: 2 },
      { minutes: 30, lowPct: -1, medianPct: 0, highPct: 1 },
    ],
    computedT: 0,
    cached: false,
  }

  it('starts at the price and widens with the horizon', () => {
    const g = coneGeometry(bars, analysis)!
    expect(g.price).toBe(100_500)
    expect(g.marks.map((m) => m.minutes)).toEqual([30, 60])
    const [thirty, sixty] = g.marks
    expect(sixty.low - sixty.high).toBeGreaterThan(thirty.low - thirty.high)
    expect(thirty.x).toBeGreaterThan(g.nowX)
  })

  it('draws nothing without ranges', () => {
    expect(coneGeometry(bars, { ...analysis, horizons: [] })).toBeNull()
  })
})

describe('the edge ladder', () => {
  it('measures bars from the 50% line and caps them', () => {
    expect(barWidth(0.5)).toBe(0)
    expect(barWidth(0.575)).toBeCloseTo(50)
    expect(barWidth(0.425)).toBeCloseTo(50)
    expect(barWidth(0.9)).toBe(100)
  })
})

describe('the architecture page', () => {
  const live = { edge: null, filings: 0, risks: 0, alertBurst: false, running: false }

  it('names only our own models', () => {
    const text = JSON.stringify(MODEL_CARDS) + JSON.stringify(architecture(live)) + JSON.stringify(RUNS_ON)
    expect(text).not.toMatch(/chronos|finbert|timesfm|moirai|kronos|qwen/i)
  })

  it('draws every product end to end with no loose arrows', () => {
    const { nodes, edges } = architecture(live)
    const ids = new Set(nodes.map((n) => n.id))
    for (const id of ['store', 'edgeModel', 'checks', 'gates', 'agent', 'brain', 'desk', 'backtester', 'builder', 'alertsOut', 'match']) {
      expect(ids.has(id), id).toBe(true)
    }
    for (const e of edges) expect(ids.has(e.from) && ids.has(e.to), `${e.from} -> ${e.to}`).toBe(true)
  })
})
