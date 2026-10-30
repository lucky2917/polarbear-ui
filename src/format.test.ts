import { describe, expect, test } from 'vitest'
import { formatPercent, formatTime } from './format.ts'

describe('formatPercent', () => {
  test('signs and rounds to 2 decimals by default (UI-SPEC 5.4)', () => {
    expect(formatPercent(1.244)).toBe('+1.24%')
    expect(formatPercent(-0.8)).toBe('-0.80%')
  })

  test('rounds to the requested decimals', () => {
    expect(formatPercent(0.42, 1)).toBe('+0.4%')
    expect(formatPercent(1.05, 1)).toBe('+1.1%')
  })

  test('drops the sign when the rounded value is zero', () => {
    expect(formatPercent(-0.04, 1)).toBe('0.0%')
  })
})

describe('formatTime', () => {
  test('shows IST as HH:mm:ss', () => {
    expect(formatTime(Date.UTC(2026, 9, 20, 5, 12, 15))).toBe('10:42:15')
  })

  test('shows IST midnight as 00, not 24', () => {
    expect(formatTime(Date.UTC(2026, 9, 19, 18, 30, 0))).toBe('00:00:00')
  })
})
