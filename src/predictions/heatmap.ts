// The Morning Edge history as one square a session (D-103): each year a calendar of weeks and weekdays, backtest and
// live days in rows of their own so the two records never read as one.

import type { EdgeHistoryDay, EdgeHistoryKind } from '../data/contract.ts'

/** `row`, the month's place among the band's months, and `nth`, the day's place in its month, lay a phone's rows out by month. */
export type Square = { session: string; kind: EdgeHistoryKind; netBps: number; week: number; weekday: number; month: number; row: number; nth: number; level: number }

/** `months`: where each month starts across a wide screen; `rows`: the months the band has days in, for a phone. */
export type Band = { kind: EdgeHistoryKind; year: number; squares: Square[]; months: { month: number; week: number }[]; rows: number[] }

const DAY_MS = 86_400_000
// Gains and losses in bps where a square's tone steps up; past the last it is full.
const STEPS = [25, 50, 100]

const utc = (session: string) => Date.parse(`${session}T00:00:00Z`)

/** Monday 0 to Sunday 6. */
const weekdayOf = (t: number) => (new Date(t).getUTCDay() + 6) % 7

/** The week of the year a day falls in, counting from the week holding 1 January, Mondays first. */
export function weekOf(session: string): number {
  const t = utc(session)
  const jan1 = Date.UTC(new Date(t).getUTCFullYear(), 0, 1)
  return Math.floor((Math.round((t - jan1) / DAY_MS) + weekdayOf(jan1)) / 7)
}

/** How strong a day's tone is, 1 to 4, by the size of its result either way. */
export function levelOf(netBps: number): number {
  return STEPS.filter((step) => Math.abs(netBps) >= step).length + 1
}

/** Bands newest first: live before backtest within a year, each with the weeks its months start in. */
export function bands(days: readonly Pick<EdgeHistoryDay, 'session' | 'kind' | 'netBps'>[]): Band[] {
  const byBand = new Map<string, Band>()
  for (const day of days) {
    const year = Number(day.session.slice(0, 4))
    const key = `${year}|${day.kind}`
    let band = byBand.get(key)
    if (!band) {
      const months = Array.from({ length: 12 }, (_, month) => ({ month, week: weekOf(`${year}-${String(month + 1).padStart(2, '0')}-01`) }))
      band = { kind: day.kind, year, squares: [], months, rows: [] }
      byBand.set(key, band)
    }
    const month = Number(day.session.slice(5, 7)) - 1
    const nth = band.squares.filter((s) => s.month === month).length
    if (!band.rows.includes(month)) band.rows.push(month)
    band.squares.push({ ...day, week: weekOf(day.session), weekday: weekdayOf(utc(day.session)), month, row: 0, nth, level: levelOf(day.netBps) })
  }
  for (const band of byBand.values()) {
    band.rows.sort((a, b) => a - b)
    for (const square of band.squares) square.row = band.rows.indexOf(square.month)
  }
  const order = (b: Band) => b.year * 2 + (b.kind === 'live' ? 1 : 0)
  return [...byBand.values()].sort((a, b) => order(b) - order(a))
}
