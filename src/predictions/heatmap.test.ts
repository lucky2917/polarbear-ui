import { describe, expect, test } from 'vitest'
import { bands, levelOf, weekOf } from './heatmap.ts'

describe('the history heatmap (D-103)', () => {
  test('a day sits in its week of the year and its weekday', () => {
    // 1 Jan 2025 was a Wednesday, so its week starts on Monday 30 Dec.
    expect(weekOf('2025-01-01')).toBe(0)
    expect(weekOf('2025-01-05')).toBe(0)
    expect(weekOf('2025-01-06')).toBe(1)
    expect(weekOf('2025-12-31')).toBe(52)
  })

  test('the tone steps with the size of the result, the same either way', () => {
    expect([levelOf(3), levelOf(-30), levelOf(60), levelOf(-120)]).toEqual([1, 2, 3, 4])
  })

  test('backtest and live days fall in bands of their own, newest first', () => {
    const out = bands([
      { session: '2025-03-04', kind: 'backtest', netBps: -121.1 },
      { session: '2026-10-21', kind: 'backtest', netBps: 139.5 },
      { session: '2026-10-22', kind: 'live', netBps: 92.9 },
    ])
    expect(out.map((b) => `${b.year} ${b.kind}`)).toEqual(['2026 live', '2026 backtest', '2025 backtest'])
    expect(out[2].squares[0]).toMatchObject({ weekday: 1, month: 2, row: 0, nth: 0, level: 4 })
    expect(out[1].rows).toEqual([9])
  })
})
