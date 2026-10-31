import { describe, expect, test } from 'vitest'
import { rebase, sparkPoints } from './curve.ts'

describe('rebase', () => {
  const equity = [{ t: 10, value: 1_000_000 }, { t: 20, value: 1_010_000 }]

  test('starts NIFTY at the first equity value and keeps its moves in proportion', () => {
    const nifty = [{ t: 5, value: 2_500_000 }, { t: 15, value: 2_550_000 }, { t: 25, value: 2_450_000 }]
    expect(rebase(nifty, equity)).toEqual([
      { t: 5, value: 1_000_000 },
      { t: 15, value: 1_020_000 },
      { t: 25, value: 980_000 },
    ])
  })

  test('gives nothing to draw without both series or with a zero first close', () => {
    expect(rebase([], equity)).toEqual([])
    expect(rebase([{ t: 5, value: 2_500_000 }], [])).toEqual([])
    expect(rebase([{ t: 5, value: 0 }], equity)).toEqual([])
  })
})

describe('sparkPoints', () => {
  test('spans the width and puts the high at the top, the low at the bottom', () => {
    expect(sparkPoints([5, 15, 10], 60, 20)).toBe('0,19 30,1 60,10')
  })

  test('draws a flat series across the middle', () => {
    expect(sparkPoints([7, 7], 60, 20)).toBe('0,10 60,10')
  })

  test('needs two points for a line', () => {
    expect(sparkPoints([7], 60, 20)).toBe('')
    expect(sparkPoints([], 60, 20)).toBe('')
  })
})
