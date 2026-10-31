import { expect, test } from 'vitest'
import { rangeStart } from './range.ts'

const IST_MIDNIGHT_31_OCT = Date.UTC(2026, 9, 30, 18, 30)

test('Today starts at midnight IST, also just after it and just before the next one', () => {
  expect(rangeStart(1, IST_MIDNIGHT_31_OCT)).toBe(IST_MIDNIGHT_31_OCT)
  expect(rangeStart(1, IST_MIDNIGHT_31_OCT + 86_399_999)).toBe(IST_MIDNIGHT_31_OCT)
  expect(rangeStart(1, IST_MIDNIGHT_31_OCT - 1)).toBe(IST_MIDNIGHT_31_OCT - 86_400_000)
})

test('7 days counts today, so it starts six midnights back', () => {
  expect(rangeStart(7, IST_MIDNIGHT_31_OCT + 3_600_000)).toBe(Date.UTC(2026, 9, 24, 18, 30))
  expect(rangeStart(90, IST_MIDNIGHT_31_OCT)).toBe(IST_MIDNIGHT_31_OCT - 89 * 86_400_000)
})
