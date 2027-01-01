// The day's two lists side by side, each in the order the model gave (D-129). Rows are short on purpose: a place, a name,
// a chance and, on the day itself, the move since the open; the rest of a pick is in the detail beside the lists.

import { Check, Search, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import type { EdgeCall, EdgeLive } from '../data/contract.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { arrow, formatPercent, formatQty, formatShare, MISSING } from '../format.ts'
import { shortName } from '../terminal/Watchlist.tsx'
import { EDGE_LISTS, lockedLine } from './describe.ts'
import { ALL_SECTORS, isNarrowed, NO_PICK_FILTER, pickRows, sectorsOf, shownPicks, type PickFilter, type PickResult, type PickRow, type PickSide, type PickSort } from './picks.ts'
import styles from './Picks.module.css'

const SORTS: { value: PickSort; label: string; live?: true }[] = [
  { value: 'rank', label: 'By rank' },
  { value: 'move', label: 'By move', live: true },
  { value: 'weight', label: 'By share of money' },
  { value: 'name', label: 'By name' },
]
const RESULTS: { value: PickResult; label: string }[] = [
  { value: 'all', label: 'All results' },
  { value: 'right', label: 'Right so far' },
  { value: 'wrong', label: 'Wrong so far' },
]
const LISTS: { value: 'both' | PickSide; label: string }[] = [
  { value: 'both', label: 'Both lists' },
  { value: 'buy', label: 'Outperformers' },
  { value: 'sell', label: 'Underperformers' },
]

type RowProps = { pick: PickRow; live: boolean; selected: boolean; onSelect: () => void }

function Row({ pick, live, selected, onSelect }: RowProps) {
  const info = useSymbolInfo(pick.symbol)
  return (
    <li className={styles.row} data-sign={pick.move === undefined ? undefined : Math.sign(pick.move)} data-right={pick.right}>
      <button type="button" aria-pressed={selected} aria-label={`${pick.symbol}, ${EDGE_LISTS[pick.side].one} ${pick.rank}`} onClick={onSelect}>
        <span className={styles.rank}>{pick.rank}</span>
        <span className={styles.name}><strong>{pick.symbol}</strong><small>{info ? shortName(info.name) : ' '}</small></span>
        <span className={styles.chance}>{formatShare(pick.chance)}</span>
        {live && (
          <span className={styles.move} data-move data-sign={pick.move === undefined ? undefined : Math.sign(pick.move)}>
            {pick.move === undefined ? MISSING : `${arrow(pick.move)} ${formatPercent(pick.move * 100)}`}
          </span>
        )}
        {live && (
          <span className={styles.verdict} title={pick.right === undefined ? undefined : pick.right ? 'Right so far' : 'Wrong so far'}>
            {pick.right === true && <Check size={14} strokeWidth={2.25} aria-label="right so far" />}
            {pick.right === false && <X size={14} strokeWidth={2} aria-label="wrong so far" />}
          </span>
        )}
      </button>
    </li>
  )
}

type ListProps = { side: PickSide; rows: PickRow[]; shown: PickRow[]; locked: number; live: boolean; selected?: string; onSelect: (pick: PickRow) => void }

function List({ side, rows, shown, locked, live, selected, onSelect }: ListProps) {
  const list = EDGE_LISTS[side]
  const scored = rows.filter((p) => p.right !== undefined)
  return (
    <section className={styles.list} data-list={side} data-live={live || undefined} aria-label={list.title}>
      <header>
        <h3>{list.title} <span>{formatQty(rows.length + locked)}</span></h3>
        <p>{scored.length > 0 ? `${formatQty(scored.filter((p) => p.right).length)} of ${formatQty(scored.length)} right so far` : list.subtitle}</p>
      </header>
      <p className={styles.head} aria-hidden="true"><span>#</span><span>Stock</span><span>Chance</span>{live && <span>Since open</span>}</p>
      {shown.length === 0 ? <p className={screen.none}>Nothing matches.</p> : (
        <ol aria-label={`${list.title} ${list.subtitle}`}>
          {shown.map((p) => <Row key={p.symbol} pick={p} live={live} selected={p.symbol === selected} onSelect={() => onSelect(p)} />)}
        </ol>
      )}
      {locked > 0 && <ProLock className={styles.lock} what={lockedLine(side, locked)} detail="Pro shows every pick on both lists." />}
    </section>
  )
}

type Props = { call: EdgeCall; live?: EdgeLive; moves: boolean; selected?: string; onSelect: (pick: PickRow) => void }

/** `moves`: whether the session's prices are still today's, so the rows carry their move (a past session never does). */
export function Picks({ call, live, moves, selected, onSelect }: Props) {
  const [filter, setFilter] = useState<PickFilter>(NO_PICK_FILTER)
  const [lists, setLists] = useState<'both' | PickSide>('both')
  const change = (part: Partial<PickFilter>) => setFilter({ ...filter, ...part })
  const rows = { buy: pickRows(call, 'buy', live), sell: pickRows(call, 'sell', live) }
  const shown = { buy: shownPicks(rows.buy, filter), sell: shownPicks(rows.sell, filter) }
  const sides: PickSide[] = lists === 'both' ? ['buy', 'sell'] : [lists]
  const total = sides.reduce((n, s) => n + rows[s].length, 0)
  const left = sides.reduce((n, s) => n + shown[s].length, 0)
  return (
    <>
      <div className={screen.tools}>
        <label className={screen.search}>
          <Search size={15} strokeWidth={1.5} aria-hidden="true" />
          <input type="search" aria-label="Find a pick" placeholder="Find a stock" value={filter.query} onChange={(e) => change({ query: e.target.value })} />
        </label>
        <select className={screen.select} aria-label="Lists" value={lists} onChange={(e) => setLists(e.target.value as 'both' | PickSide)}>
          {LISTS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <select className={screen.select} aria-label="Sector" value={filter.sector} onChange={(e) => change({ sector: e.target.value })}>
          <option value={ALL_SECTORS}>All sectors</option>
          {sectorsOf(call).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {moves && (
          <select className={screen.select} aria-label="Result so far" value={filter.result} onChange={(e) => change({ result: e.target.value as PickResult })}>
            {RESULTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        )}
        <select className={screen.select} aria-label="Sort" value={filter.sort} onChange={(e) => change({ sort: e.target.value as PickSort })}>
          {SORTS.filter((s) => moves || !s.live).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        {isNarrowed(filter) && (
          <>
            <Button variant="ghost" size={28} onClick={() => setFilter({ ...NO_PICK_FILTER, sort: filter.sort })}>Clear</Button>
            <span className={screen.count}>{formatQty(left)} of {formatQty(total)}</span>
          </>
        )}
      </div>
      <div className={screen.body}>
        <div className={styles.pair} data-one={lists !== 'both' || undefined}>
          {sides.map((side) => (
            <List key={side} side={side} rows={rows[side]} shown={shown[side]} locked={(side === 'buy' ? call.lockedBuy : call.lockedSell) ?? 0} live={moves} selected={selected} onSelect={onSelect} />
          ))}
        </div>
      </div>
    </>
  )
}
