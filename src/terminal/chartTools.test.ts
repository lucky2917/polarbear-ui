import { describe, expect, test } from 'vitest'
import { collapsed } from './chartTools.ts'

describe('drawings that cannot be read', () => {
  test('a Fibonacci retracement with both points at one price is collapsed; any other drawing is kept', () => {
    expect(collapsed('fibonacciLine', { points: [{ value: 1164.98 }, { value: 1164.98 }] })).toBe(true)
    expect(collapsed('fibonacciLine', { points: [{ value: 1150 }, { value: 1180 }] })).toBe(false)
    expect(collapsed('fibonacciLine', { points: [{ value: 1150 }] })).toBe(false)
    expect(collapsed('horizontalStraightLine', { points: [{ value: 1164.98 }, { value: 1164.98 }] })).toBe(false)
  })
})
