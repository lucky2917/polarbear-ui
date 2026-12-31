// The dawn board (D-102): the Morning Edge's expected outperformers and underperformers as cards, revealed in the call's order when the
// page opens. Every card names its stock in full, its chance and its share of the money; on today's session, its move
// since the open once the live score sends it. A free plan's locked rows read as one card that says what they hold.

import { Link } from 'react-router'
import { useState, type CSSProperties } from 'react'
import { ProLock } from '../components/ProLock.tsx'
import { Segmented } from '../components/Segmented.tsx'
import type { EdgeDay, EdgeLivePick, EdgePick } from '../data/contract.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { arrow, formatPercent, formatShare, MISSING } from '../format.ts'
import { shortName } from '../terminal/Watchlist.tsx'
import { EDGE_LISTS, lockedLine, sectorName } from './describe.ts'
import styles from './Board.module.css'

type Side = keyof typeof EDGE_LISTS

/** Right so far: a leader beating the 500's average, a laggard lagging it. */
function rightSoFar(side: Side, move: number, average: number | undefined): boolean | undefined {
  if (average === undefined) return undefined
  return side === 'buy' ? move > average : move < average
}

function Card({ side, pick, rank, live, average }: { side: Side; pick: EdgePick; rank: number; live?: EdgeLivePick; average?: number }) {
  const info = useSymbolInfo(pick.symbol)
  const move = live?.move ?? undefined
  return (
    <li className={styles.card} style={{ '--i': rank } as CSSProperties} data-sign={move === undefined ? undefined : Math.sign(move)} data-right={move === undefined ? undefined : rightSoFar(side, move, average)}>
      <span className={styles.rank} aria-label={`${EDGE_LISTS[side].one} ${rank}`}>{rank}</span>
      <Link to={`/predictions/${encodeURIComponent(pick.symbol)}`} className={styles.symbol}>{pick.symbol}</Link>
      <span className={styles.name}>{info ? shortName(info.name) : ' '}</span>
      <span className={styles.chance}>
        <strong>{formatShare(pick.chance)}</strong> chance to beat the 500
      </span>
      <span className={styles.facts}>
        {sectorName(pick.sector) ?? MISSING} · {pick.weight === undefined ? MISSING : formatShare(pick.weight)} of the money
      </span>
      {live && (
        <span className={styles.move} data-move data-sign={move === undefined ? undefined : Math.sign(move)}>
          {move === undefined ? MISSING : `${arrow(move)} ${formatPercent(move * 100)}`} <span className={styles.since}>since the open</span>
        </span>
      )}
    </li>
  )
}

function Side({ side, picks, locked, live, average }: { side: Side; picks: EdgePick[]; locked: number; live?: Map<string, EdgeLivePick>; average?: number }) {
  const list = EDGE_LISTS[side]
  return (
    <section className={styles.side} data-list={side} aria-label={list.title}>
      <h3 className={styles.title}>
        <span className={styles.count}>{picks.length + locked}</span> {list.title.toLowerCase()} <span className={styles.subtitle}>{list.subtitle}</span>
      </h3>
      <ol className={styles.cards} aria-label={`${list.title} ${list.subtitle}`}>
        {picks.map((pick, i) => (
          <Card key={pick.symbol} side={side} pick={pick} rank={i + 1} live={live && (live.get(pick.symbol) ?? { symbol: pick.symbol, side, move: null, ltp: null })} average={average} />
        ))}
      </ol>
      {locked > 0 && <ProLock className={styles.lock} what={lockedLine(side, locked)} detail="Pro shows every pick on both lists." />}
    </section>
  )
}

type Props = { edge: EdgeDay; live?: EdgeLivePick[]; average?: number }

/** Without `live` the cards leave out the move: the session is over or officially scored. */
export function Board({ edge, live, average }: Props) {
  const [side, setSide] = useState<Side>('buy')
  if (!edge.call) return null
  const bySymbol = live && new Map(live.map((p) => [p.symbol, p]))
  return (
    <div className={styles.board} data-side={side}>
      <div className={styles.tabs}>
        <Segmented label="List" options={[{ value: 'buy', label: EDGE_LISTS.buy.tab }, { value: 'sell', label: EDGE_LISTS.sell.tab }] as const} value={side} onChange={setSide} />
      </div>
      <div className={styles.pair}>
        <Side side="buy" picks={edge.call.buy} locked={edge.call.lockedBuy ?? 0} live={bySymbol} average={average} />
        <Side side="sell" picks={edge.call.sell} locked={edge.call.lockedSell ?? 0} live={bySymbol} average={average} />
      </div>
    </div>
  )
}
