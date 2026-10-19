import { describe, expect, test } from 'vitest'
import { formatTime } from './format.ts'

describe('formatTime', () => {
  test('shows IST as HH:mm:ss', () => {
    expect(formatTime(Date.UTC(2026, 9, 20, 5, 12, 15))).toBe('10:42:15')
  })

  test('shows IST midnight as 00, not 24', () => {
    expect(formatTime(Date.UTC(2026, 9, 19, 18, 30, 0))).toBe('00:00:00')
  })
})
