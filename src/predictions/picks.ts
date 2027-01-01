import type { EdgeCall, EdgeLive, EdgePick } from '../data/contract.ts'
import { sectorName } from './describe.ts'

export type PickSide = 'buy' | 'sell'
/** A pick with its place on its list, and its move since the open once the live score sends one. */
export type PickRow = EdgePick & { side: PickSide; rank: number; move?: number; against?: number; right?: boolean }

export type PickSort = 'rank' | 'move' | 'weight' | 'name'
export type PickResult = 'all' | 'right' | 'wrong'
export type PickFilter = { query: string; sector: string; result: PickResult; sort: PickSort }

export const ALL_SECTORS = ''
export const NO_PICK_FILTER: PickFilter = { query: '', sector: ALL_SECTORS, result: 'all', sort: 'rank' }

/** Each list as rows; a pick is right so far when an outperformer is above the 500's average, or an underperformer below it. */
export function pickRows(call: EdgeCall, side: PickSide, live: EdgeLive | undefined): PickRow[] {
  const moves = new Map(live?.byPick.filter((p) => p.side === side).map((p) => [p.symbol, p.move]))
  const average = live?.average
  return call[side].map((pick, i) => {
    const move = moves.get(pick.symbol) ?? undefined
    const against = move === undefined || average === undefined ? undefined : move - average
    return { ...pick, side, rank: i + 1, move, against, right: against === undefined ? undefined : side === 'buy' ? against > 0 : against < 0 }
  })
}

const sectorOf = (p: EdgePick) => sectorName(p.sector) ?? 'Other'

export const sectorsOf = (call: EdgeCall): string[] => [...new Set([...call.buy, ...call.sell].map(sectorOf))].sort()

const last = (n: number | undefined) => n ?? -Infinity

const ORDER: Record<PickSort, (a: PickRow, b: PickRow) => number> = {
  rank: (a, b) => a.rank - b.rank,
  // The ones doing best for their list first: an outperformer that rose, an underperformer that fell.
  move: (a, b) => last(b.move === undefined ? undefined : b.side === 'buy' ? b.move : -b.move) - last(a.move === undefined ? undefined : a.side === 'buy' ? a.move : -a.move) || a.rank - b.rank,
  weight: (a, b) => last(b.weight) - last(a.weight) || a.rank - b.rank,
  name: (a, b) => a.symbol.localeCompare(b.symbol),
}

export function shownPicks(rows: PickRow[], f: PickFilter): PickRow[] {
  const query = f.query.trim().toLowerCase()
  return rows
    .filter((p) => p.symbol.toLowerCase().includes(query) && (f.sector === ALL_SECTORS || sectorOf(p) === f.sector) && (f.result === 'all' || p.right === (f.result === 'right')))
    .sort(ORDER[f.sort])
}

export const isNarrowed = (f: PickFilter): boolean => f.query !== '' || f.sector !== ALL_SECTORS || f.result !== 'all'
