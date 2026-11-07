import type { Billing } from '../data/contract.ts'

const DAY_MS = 86_400_000
const IST = '+05:30'
// A free plan has no paid period, so its gauge shows the month ahead.
const MONTH_DAYS = 30

export type Gauge = {
  /** Where the month ends: the paid period's end on a paid plan, otherwise a month from today. */
  endT: number
  /** The month's length in days, at least one. */
  days: number
  /** How much of that month the credits last at the person's pace, 0 to 1; the whole month with no use to go by. */
  share: number
}

/** The month the credits gauge spans, and how far into it the engine's `runsOutAt` falls. */
export function monthGauge(b: Pick<Billing, 'plan' | 'periodEndT' | 'runsOutAt'>, todayStart: number): Gauge {
  const endT = b.plan !== 'free' && b.periodEndT !== null ? b.periodEndT : todayStart + MONTH_DAYS * DAY_MS
  const days = Math.max(1, (endT - todayStart) / DAY_MS)
  if (b.runsOutAt === null) return { endT, days, share: 1 }
  const lasts = (Date.parse(`${b.runsOutAt}T00:00:00${IST}`) - todayStart) / DAY_MS
  return { endT, days, share: Math.min(1, Math.max(0, lasts / days)) }
}
