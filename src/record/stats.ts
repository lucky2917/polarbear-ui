// The fund-style figures of a run of days, worked out from each day's result after charges. A period is the plain sum of
// its days: nothing is reinvested and no leverage is added, so no figure grows by compounding.

import type { EdgeHistoryDay } from '../data/contract.ts'

export type DayResult = { session: string; net: number }
const SESSIONS_A_YEAR = 252
/** Below this many days a yearly ratio says more about chance than about the model. */
export const ENOUGH_FOR_RATIO = 20

/** Days in percent, oldest first. */
export const resultsOf = (days: EdgeHistoryDay[], kind: EdgeHistoryDay['kind']): DayResult[] =>
  days.filter((d) => d.kind === kind).map((d) => ({ session: d.session, net: d.netBps / 100 })).sort((a, b) => a.session.localeCompare(b.session))

export type Point = { session: string; total: number; drop: number }

/** The running total with how far it stands below its highest point so far, from a start of zero. */
export function curveOf(days: DayResult[]): Point[] {
  let total = 0
  let peak = 0
  return days.map(({ session, net }) => {
    total += net
    peak = Math.max(peak, total)
    return { session, total, drop: total - peak }
  })
}

export type Figures = { sessions: number; total: number; average: number; winRate: number; best: DayResult; worst: DayResult; maxDrop: number; sharpe?: number; averageWin?: number; averageLoss?: number }

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

export function figuresOf(days: DayResult[]): Figures | undefined {
  if (days.length === 0) return undefined
  const nets = days.map((d) => d.net)
  const average = mean(nets)
  const spread = Math.sqrt(nets.reduce((sum, n) => sum + (n - average) ** 2, 0) / Math.max(1, nets.length - 1))
  const wins = nets.filter((n) => n > 0)
  const losses = nets.filter((n) => n < 0)
  return {
    sessions: days.length,
    total: nets.reduce((a, b) => a + b, 0),
    average,
    winRate: wins.length / days.length,
    best: days.reduce((a, b) => (b.net > a.net ? b : a)),
    worst: days.reduce((a, b) => (b.net < a.net ? b : a)),
    maxDrop: Math.min(...curveOf(days).map((p) => p.drop)),
    sharpe: days.length >= ENOUGH_FOR_RATIO && spread > 0 ? (average / spread) * Math.sqrt(SESSIONS_A_YEAR) : undefined,
    averageWin: wins.length ? mean(wins) : undefined,
    averageLoss: losses.length ? mean(losses) : undefined,
  }
}

export type MonthRow = { year: string; months: (number | undefined)[]; total: number }

/** Each year's months as sums of their days, newest year first; a month without a session stays empty. */
export function monthsOf(days: DayResult[]): MonthRow[] {
  const rows = new Map<string, MonthRow>()
  for (const { session, net } of days) {
    const year = session.slice(0, 4)
    const row = rows.get(year) ?? { year, months: Array.from({ length: 12 }, () => undefined), total: 0 }
    const month = Number(session.slice(5, 7)) - 1
    row.months[month] = (row.months[month] ?? 0) + net
    row.total += net
    rows.set(year, row)
  }
  return [...rows.values()].sort((a, b) => b.year.localeCompare(a.year))
}

export const SPANS = [
  { value: '1m', label: '1 month', months: 1 },
  { value: '3m', label: '3 months', months: 3 },
  { value: '6m', label: '6 months', months: 6 },
  { value: '1y', label: '1 year', months: 12 },
  { value: 'all', label: 'All', months: undefined },
] as const
export type Span = (typeof SPANS)[number]['value']

/** The days of the last months, counted back from the newest day there is rather than from today. */
export function lastMonths(days: DayResult[], months: number | undefined): DayResult[] {
  const last = days.at(-1)
  if (!last || months === undefined) return days
  const [year, month, day] = last.session.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1 - months, 1))
  // The 31st less one month is the shorter month's last day, not a day in the month after it.
  const end = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(day, end))
  const from = first.toISOString().slice(0, 10)
  return days.filter((d) => d.session > from)
}

export type Bin = { from: number; to: number; count: number }

/** How many days landed in each half-percent band; the ends hold everything beyond them. */
export function spreadOf(days: DayResult[], width = 0.5, reach = 3): Bin[] {
  const bins: Bin[] = []
  for (let from = -reach; from < reach - 1e-9; from += width) bins.push({ from, to: from + width, count: 0 })
  for (const { net } of days) bins[Math.min(bins.length - 1, Math.max(0, Math.floor((net + reach) / width)))].count++
  return bins
}
