// Today's Morning Edge as a ladder: each pick's chance to beat the 500, drawn from the 50% line,
// likely leaders to the right and likely laggards to the left, longest bar at the top.

import type { EdgeDay } from '../data/contract.ts'
import { formatShare } from '../format.ts'
import { EDGE_LISTS } from '../predictions/describe.ts'
import styles from './EdgeLadder.module.css'

/** The ladder's half-width covers chances from 50% out to 50% plus this. */
const SPREAD = 0.15

export function barWidth(chance: number): number {
  return Math.min(100, (Math.abs(chance - 0.5) / SPREAD) * 100)
}

export function EdgeLadder({ edge }: { edge: EdgeDay | null }) {
  if (!edge?.call) return <p className={styles.empty}>No Morning Edge lists for this session.</p>
  const rows = Math.max(edge.call.buy.length, edge.call.sell.length)
  return (
    <div className={styles.ladder} role="table" aria-label="Morning Edge chances to beat the 500">
      <div className={styles.head} role="row">
        <span role="columnheader">{EDGE_LISTS.sell.title}</span>
        <span role="columnheader">{EDGE_LISTS.buy.title}</span>
      </div>
      {Array.from({ length: rows }, (_, i) => {
        const sell = edge.call!.sell[i]
        const buy = edge.call!.buy[i]
        return (
          <div key={i} className={styles.row} role="row">
            <div className={styles.side} role="cell">
              {sell && (
                <>
                  <span className={styles.symbol}>{sell.symbol}</span>
                  <span className={styles.chance}>{formatShare(sell.chance)}</span>
                  <span className={styles.track}>
                    <span className={styles.sell} style={{ width: `${barWidth(sell.chance)}%` }} />
                  </span>
                </>
              )}
            </div>
            <div className={styles.side} role="cell">
              {buy && (
                <>
                  <span className={styles.track}>
                    <span className={styles.buy} style={{ width: `${barWidth(buy.chance)}%` }} />
                  </span>
                  <span className={styles.chance}>{formatShare(buy.chance)}</span>
                  <span className={styles.symbol}>{buy.symbol}</span>
                </>
              )}
            </div>
          </div>
        )
      })}
      <p className={styles.caption}>
        Chance to beat the average of the 500 from open to close, said by {edge.call.model} before the open on {edge.session}, from {edge.call.stocks} stocks.
      </p>
    </div>
  )
}
