export const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
  { value: 'quarter', label: '90 days' },
  { value: 'year', label: '1 year' },
  { value: 'custom', label: 'Custom' },
] as const

export type PeriodId = (typeof PERIODS)[number]['value']
/** IST calendar days, both included. */
export type Range = { from: string; to: string }

const DAYS: Record<Exclude<PeriodId, 'custom'>, number> = { today: 1, week: 7, month: 30, quarter: 90, year: 365 }
const DAY_MS = 86_400_000
const IST_MS = 19_800_000

export function rangeOf(period: Exclude<PeriodId, 'custom'>, today: string): Range {
  const from = Date.parse(`${today}T00:00:00Z`) - (DAYS[period] - 1) * DAY_MS
  return { from: new Date(from).toISOString().slice(0, 10), to: today }
}

export const inRange = (session: string, { from, to }: Range) => session >= from && session <= to

/** The range as instants: from the first IST midnight up to, but not including, the one after the last day. */
export function instants({ from, to }: Range): { from: number; to: number } {
  return { from: Date.parse(`${from}T00:00:00Z`) - IST_MS, to: Date.parse(`${to}T00:00:00Z`) - IST_MS + DAY_MS }
}
