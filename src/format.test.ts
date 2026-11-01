import { describe, expect, test } from 'vitest'
import { arrow, formatChange, formatCreditRange, formatCredits, formatRupees, formatMoney, formatMoneyChange, formatMoneyCompact, formatPercent, formatStamp, formatTime, formatVolume } from './format.ts'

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

  test('adds the date to instants before today', () => {
    const istMidnight = Date.UTC(2026, 9, 19, 18, 30, 0)
    expect(formatStamp(istMidnight, istMidnight)).toBe('00:00:00')
    expect(formatStamp(istMidnight - 1_000, istMidnight)).toBe('19 Oct 2026 23:59:59')
  })
})

describe('money and volume (UI-SPEC 5.4)', () => {
  test('money keeps two decimals and Indian grouping', () => {
    expect(formatMoney(12_345_678)).toBe('₹1,23,456.78')
    expect(formatMoney(-1_200)).toBe('-₹12.00')
    expect(formatMoneyChange(123_450)).toBe('+₹1,234.50')
    expect(formatMoneyChange(0)).toBe('₹0.00')
  })

  test('compact money turns at one lakh and one crore', () => {
    expect(formatMoneyCompact(9_999_999)).toBe('₹99,999.99')
    expect(formatMoneyCompact(10_000_000)).toBe('₹1.00 L')
    expect(formatMoneyCompact(124_000_000)).toBe('₹12.40 L')
    expect(formatMoneyCompact(1_240_000_000)).toBe('₹1.24 Cr')
    expect(formatMoneyCompact(-1_000_000_000)).toBe('-₹1.00 Cr')
  })

  test('changes, volumes and arrows', () => {
    expect(formatChange(1_235)).toBe('+12.35')
    expect(formatChange(-80)).toBe('-0.80')
    expect(formatVolume(45_210)).toBe('45,210')
    expect(formatVolume(18_400_000)).toBe('1.84 Cr')
    expect([arrow(1), arrow(-1), arrow(0)]).toEqual(['▲', '▼', ''])
  })
})

describe('prices and credits', () => {
  test('plan prices are whole rupees with Indian grouping', () => {
    expect(formatRupees(69_900)).toBe('₹699')
    expect(formatRupees(599_900)).toBe('₹5,999')
    expect(formatRupees(1_00_00_000)).toBe('₹1,00,000')
    expect(formatRupees(0)).toBe('₹0')
    expect(formatRupees(9_950)).toBe('₹99.50')
  })

  test('credits read as a count, and none reads as free', () => {
    expect(formatCredits(3)).toBe('3 credits')
    expect(formatCredits(1)).toBe('1 credit')
    expect(formatCredits(0)).toBe('Free')
    expect(formatCredits(1200)).toBe('1,200 credits')
  })

  test('a question paid by effort shows its usual range', () => {
    expect(formatCreditRange({ low: 8, high: 12 })).toBe('8 to 12 credits')
    expect(formatCreditRange({ low: 15, high: 25 })).toBe('15 to 25 credits')
    expect(formatCreditRange({ low: 3, high: 3 })).toBe('3 credits')
  })
})
