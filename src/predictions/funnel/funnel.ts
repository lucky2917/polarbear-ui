// "How today's picks were made" from the edge file's facts (platform contract section 11) and the live score
// (section 6). Nothing is computed that the engine did not send except which pick is right so far.

import type { EdgeDay, EdgeLive, EdgePick, GapDrop } from '../../data/contract.ts'

/** One pick with its live move since the open, and whether it is doing what its list said, once both are known. */
export type Tile = EdgePick & { move?: number; right?: boolean }

export type Funnel = {
  ranked: number
  dataThrough: string
  dropped: GapDrop[]
  leaders: Tile[]
  laggards: Tile[]
  /** Picks a free plan does not see, counted by the engine; Pro sees them. */
  lockedLeaders: number
  lockedLaggards: number
  /** The live score once it has numbers; `waiting` says why it has none yet. */
  score?: Required<Pick<EdgeLive, 'netBps' | 'leadersMove' | 'laggardsMove' | 'average'>> & Pick<EdgeLive, 'leadersBeating' | 'laggardsLagging' | 'asOfT'>
  waiting?: string
}

function tiles(picks: EdgePick[], side: 'buy' | 'sell', live: EdgeLive | undefined): Tile[] {
  const moves = new Map(live?.byPick.filter((p) => p.side === side).map((p) => [p.symbol, p.move]))
  const average = live?.average
  return picks.map((pick) => {
    const move = moves.get(pick.symbol) ?? undefined
    if (move === undefined || average === undefined) return { ...pick, move }
    return { ...pick, move, right: side === 'buy' ? move > average : move < average }
  })
}

/** The funnel for a session with lists, or undefined when the edge file has none. */
export function buildFunnel(edge: EdgeDay, live?: EdgeLive): Funnel | undefined {
  const call = edge.call
  if (!call) return undefined
  const { netBps, leadersMove, laggardsMove, average } = live ?? {}
  const scored = netBps !== undefined && leadersMove !== undefined && laggardsMove !== undefined && average !== undefined
  return {
    ranked: call.stocks,
    dataThrough: call.dataThrough,
    dropped: call.dropped,
    leaders: tiles(call.buy, 'buy', live),
    laggards: tiles(call.sell, 'sell', live),
    lockedLeaders: edge.lockedBuy ?? 0,
    lockedLaggards: edge.lockedSell ?? 0,
    score: scored && live ? { netBps, leadersMove, laggardsMove, average, leadersBeating: live.leadersBeating, laggardsLagging: live.laggardsLagging, asOfT: live.asOfT } : undefined,
    waiting: scored ? undefined : live?.waiting,
  }
}
