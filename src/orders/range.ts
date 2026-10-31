import { istDayStart } from '../data/live.ts'

const DAY_MS = 86_400_000

/** UI-SPEC 7.5 date range presets, in IST calendar days counting today. */
export const RANGES = [
  { value: '1', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const

export type RangeDays = (typeof RANGES)[number]['value']

/** Midnight IST at the start of the last `days` calendar days, today included. */
export function rangeStart(days: number, now: number): number {
  return istDayStart(now) - (days - 1) * DAY_MS
}
