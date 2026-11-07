import { describe, expect, test } from 'vitest'
import { barAt, collapsed, spreadLabels } from './chartTools.ts'

describe('drawings that cannot be read', () => {
  test('a Fibonacci retracement with both points at one price is collapsed; any other drawing is kept', () => {
    expect(collapsed('fibonacciLine', { points: [{ value: 1164.98 }, { value: 1164.98 }] })).toBe(true)
    expect(collapsed('fibonacciLine', { points: [{ value: 1150 }, { value: 1180 }] })).toBe(false)
    expect(collapsed('fibonacciLine', { points: [{ value: 1150 }] })).toBe(false)
    expect(collapsed('horizontalStraightLine', { points: [{ value: 1164.98 }, { value: 1164.98 }] })).toBe(false)
  })
})

describe('marks and level labels', () => {
  test('a fill belongs to the last bar that started at or before it', () => {
    expect(barAt([100, 200, 300], 250)).toBe(1)
    expect(barAt([100, 200, 300], 300)).toBe(2)
    expect(barAt([100, 200, 300], 99)).toBe(-1)
    expect(barAt([], 5)).toBe(-1)
  })

  test('close levels get labels a line apart, in their own order, below the legend', () => {
    expect(spreadLabels([100, 102, 300], 40)).toEqual([97, 110, 297])
    expect(spreadLabels([20, 200], 40)).toEqual([40, 197])
  })
})
