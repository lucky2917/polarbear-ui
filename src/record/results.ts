// The record as files: one line a day, or one line a pick.

import type { EdgeHistoryDay } from '../data/contract.ts'
import { toCsv, type Cell } from '../export/csv.ts'
import { EDGE_LISTS, HISTORY_KINDS, sectorName } from '../predictions/describe.ts'

const percent = (bps: number): Cell => Number((bps / 100).toFixed(4))

export const dailyCsv = (days: EdgeHistoryDay[]): string =>
  toCsv(
    ['Date', 'Type', 'Before charges (%)', 'After charges (%)', 'Outperformers (%)', 'Underperformers (%)', 'NIFTY 50 (%)', 'Average stock (%)', 'Outperformer picks', 'Underperformer picks'],
    days.map((d) => [d.session, HISTORY_KINDS[d.kind].label, percent(d.grossBps), percent(d.netBps), percent(d.buySideBps), percent(d.sellSideBps), d.market.niftyPct, d.market.averagePct, d.buy.length + (d.lockedBuy ?? 0), d.sell.length + (d.lockedSell ?? 0)]),
  )

export const picksCsv = (days: EdgeHistoryDay[]): string =>
  toCsv(
    ['Date', 'Type', 'List', 'Rank', 'Symbol', 'Sector', 'Weight (%)', 'Move (%)', 'Against the average (%)'],
    days.flatMap((d) =>
      (['buy', 'sell'] as const).flatMap((side) =>
        d[side].map((p, i): Cell[] => [d.session, HISTORY_KINDS[d.kind].label, EDGE_LISTS[side].title, i + 1, p.symbol, sectorName(p.sector), p.weight === undefined ? undefined : Number((p.weight * 100).toFixed(2)), p.movePct, p.vsAveragePct]),
      ),
    ),
  )
