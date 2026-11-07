import { describe, expect, test } from 'vitest'
import { monthGauge } from './gauge.ts'

const DAY = 86_400_000
// Midnight IST of 7 Nov 2026.
const TODAY = Date.parse('2026-11-07T00:00:00+05:30')

describe('monthGauge', () => {
  test("spans Pro's paid period and fills to the day the credits run out", () => {
    expect(monthGauge({ plan: 'pro_monthly', periodEndT: TODAY + 20 * DAY, runsOutAt: '2026-11-17' }, TODAY)).toEqual({ endT: TODAY + 20 * DAY, days: 20, share: 0.5 })
  })

  test('a free plan spans the month ahead', () => {
    expect(monthGauge({ plan: 'free', periodEndT: null, runsOutAt: '2026-11-13' }, TODAY)).toEqual({ endT: TODAY + 30 * DAY, days: 30, share: 0.2 })
  })

  test('credits lasting past the month fill it, and with no use to go by the month is full', () => {
    expect(monthGauge({ plan: 'pro_monthly', periodEndT: TODAY + 20 * DAY, runsOutAt: '2027-01-07' }, TODAY).share).toBe(1)
    expect(monthGauge({ plan: 'free', periodEndT: null, runsOutAt: null }, TODAY).share).toBe(1)
  })

  test('credits that run out today show an empty month', () => {
    expect(monthGauge({ plan: 'free', periodEndT: null, runsOutAt: '2026-11-07' }, TODAY).share).toBe(0)
  })
})
