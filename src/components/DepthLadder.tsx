import type { CSSProperties } from 'react'
import type { Level } from '../data/contract.ts'
import { useDepth } from '../data/live.ts'
import { formatPrice, formatQty } from '../format.ts'
import styles from './DepthLadder.module.css'

const LEVELS = 5

/** Each bar's width as a share of the largest level on screen (UI-SPEC 7.2). */
export function barShares(bids: Level[], asks: Level[]): { bids: number[]; asks: number[] } {
  const largest = Math.max(0, ...bids.map((l) => l.qty), ...asks.map((l) => l.qty))
  const share = (l: Level) => (largest > 0 ? l.qty / largest : 0)
  return { bids: bids.map(share), asks: asks.map(share) }
}

const bar = (share: number | undefined) => ({ '--share': share ?? 0 }) as CSSProperties

/** A price that fills the ticket when there is one to fill; plain text otherwise. */
function Price({ level, className, onPrice }: { level: Level | undefined; className: string; onPrice?: (price: number) => void }) {
  if (!level) return <span />
  if (!onPrice) return <span className={className}>{formatPrice(level.price)}</span>
  return <button type="button" className={className} onClick={() => onPrice(level.price)}>{formatPrice(level.price)}</button>
}

/** Five best bids and asks; clicking a price hands it to the order ticket. */
export function DepthLadder({ symbol, onPrice }: { symbol: string; onPrice?: (price: number) => void }) {
  const depth = useDepth(symbol)
  if (!depth || (depth.bids.length === 0 && depth.asks.length === 0)) {
    return <p className={styles.empty}>Depth not available for this symbol.</p>
  }
  const bids = depth.bids.slice(0, LEVELS)
  const asks = depth.asks.slice(0, LEVELS)
  const shares = barShares(bids, asks)
  const total = depth.totalBidQty + depth.totalAskQty
  const bidShare = total > 0 ? (depth.totalBidQty / total) * 100 : 50
  return (
    <div className={styles.ladder} role="group" aria-label={`Market depth for ${symbol}`}>
      <div className={styles.head} aria-hidden="true">
        <span>Orders</span>
        <span>Qty</span>
        <span>Bid</span>
        <span>Ask</span>
        <span>Qty</span>
        <span>Orders</span>
      </div>
      {Array.from({ length: LEVELS }, (_, i) => {
        const bid = bids[i]
        const ask = asks[i]
        return (
          <div key={i} className={styles.row}>
            <div className={styles.bid} style={bar(shares.bids[i])}>
              <span>{bid ? formatQty(bid.orders) : ''}</span>
              <span>{bid ? formatQty(bid.qty) : ''}</span>
              <Price level={bid} className={styles.bidPrice} onPrice={onPrice} />
            </div>
            <div className={styles.ask} style={bar(shares.asks[i])}>
              <Price level={ask} className={styles.askPrice} onPrice={onPrice} />
              <span>{ask ? formatQty(ask.qty) : ''}</span>
              <span>{ask ? formatQty(ask.orders) : ''}</span>
            </div>
          </div>
        )
      })}
      <div className={styles.totals}>
        <span>{formatQty(depth.totalBidQty)}</span>
        <div className={styles.split} aria-hidden="true">
          <span className={styles.splitBid} style={{ width: `${bidShare}%` }} />
        </div>
        <span>{formatQty(depth.totalAskQty)}</span>
      </div>
    </div>
  )
}
