// UI-SPEC 7.2 watchlist: list tabs, filter, rows with live price and change, B and S on hover,
// drag to reorder, remove and move between lists. Lists are saved through the engine.

import { Lock, MoreHorizontal, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Link } from 'react-router'
import { Popover } from '../components/Popover.tsx'
import { Sparkline } from '../components/Sparkline.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import { todaysCloses } from '../data/candles.ts'
import type { SymbolInfo, Watchlist as List } from '../data/contract.ts'
import { isStale, session, useNow, useQuote, useValue } from '../data/live.ts'
import { ensureSymbols, searchSymbols, useSymbolInfo } from '../data/symbols.ts'
import { MAX_LISTS, MAX_SYMBOLS, saveWatchlists } from '../data/watchlists.ts'
import { arrow, formatPercent, formatPrice, MISSING } from '../format.ts'
import { shortSession } from './trail.ts'
import { changePct } from '../shell/Indicators.tsx'
import { rankLabel, rankWords, type EdgeRank, type SmartList } from './ai.ts'
import { useFlash } from './useFlash.ts'
import styles from './Watchlist.module.css'

/** What the cockpit's AI layer knows about the symbols on screen (UI-SPEC 7.2a). */
export type Ai = { ranks: Map<string, EdgeRank>; risks: Map<string, number>; lists: SmartList[] }

/** The stocks the agent traded in its latest session, which their rows point out (D-99). */
export type Traded = { symbols: ReadonlySet<string>; session: string }

/** A company's name without the legal suffix every one of them carries, so more of the name fits. */
export const shortName = (name: string) => name.replace(/\s+(Limited|Ltd\.?)$/i, '')

function useSpark(symbol: string, ltp: number | undefined, row: RefObject<HTMLElement | null>): number[] {
  const [closes, setCloses] = useState<number[]>([])
  useEffect(() => {
    const el = row.current
    if (!el) return
    let alive = true
    // Asked only once the row is in view, so a long list does not ask for every symbol at once (D-65).
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      void todaysCloses(symbol).then((c) => alive && setCloses(c))
    })
    seen.observe(el)
    return () => {
      alive = false
      seen.disconnect()
    }
  }, [symbol, row])
  return ltp === undefined || closes.length === 0 ? closes : [...closes, ltp]
}

function Chips({ symbol, ai }: { symbol: string; ai: Ai }) {
  const rank = ai.ranks.get(symbol)
  const risk = ai.risks.get(symbol)
  if (!rank && risk === undefined) return null
  return (
    <span className={styles.chips}>
      {rank && <span className={styles.chip} data-side={rank.side} title={rankWords(rank)}>{rankLabel(rank)}</span>}
      {risk !== undefined && <span className={styles.chip} data-risk title={`Big-move risk ${(risk * 100).toFixed(1)}% in the next 30 minutes`}>Move risk</span>}
    </span>
  )
}

type Props = {
  traded?: Traded
  lists: List[]
  active: number
  onActive: (index: number) => void
  ai: Ai
  /** The smart list on screen instead of one of the person's lists. */
  smart?: SmartList['id']
  onSmart: (id: SmartList['id'] | undefined) => void
  /** Symbols a list may hold on this plan (contract section 9). */
  symbolLimit: number
  selected: string
  onSelect: (symbol: string) => void
  onTrade: (symbol: string, side: 'buy' | 'sell') => void
}

async function save(lists: List[]) {
  try {
    await saveWatchlists(lists)
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Could not save the watchlist.', 'error')
  }
}

function Row({ symbol, first, selected, lists, active, ai, traded, editable, onSelect, onTrade, onDragStart, onDrop }: {
  symbol: string
  traded?: Traded
  /** The first row is the coach marks' first stop (D-68). */
  first: boolean
  selected: boolean
  lists: List[]
  active: number
  ai: Ai
  /** A smart list is read-only: no reordering, removing or moving. */
  editable: boolean
  onSelect: () => void
  onTrade: (side: 'buy' | 'sell') => void
  onDragStart: () => void
  onDrop: () => void
}) {
  const row = useRef<HTMLLIElement>(null)
  const q = useQuote(symbol)
  const spark = useSpark(symbol, q?.ltp, row)
  const info = useSymbolInfo(symbol)
  const phase = useValue(session)?.phase
  const flash = useFlash(q?.ltp)
  const pct = q && changePct(q.ltp, q.prevClose)
  const now = useNow()
  // One quiet status for the feed lives in the TopBar; a row dims only when its own price stalls in a live session.
  const stale = phase === 'open' && isStale(q, phase, now)
  const menuId = `wl-${symbol.replace(/[^a-zA-Z0-9]/g, '-')}`

  function remove() {
    document.getElementById(menuId)?.hidePopover()
    void save(lists.map((l, i) => (i === active ? { ...l, symbols: l.symbols.filter((s) => s !== symbol) } : l)))
  }
  function moveTo(target: number) {
    document.getElementById(menuId)?.hidePopover()
    if (lists[target].symbols.length >= MAX_SYMBOLS) return toast(`${lists[target].name} already has ${MAX_SYMBOLS} symbols.`, 'error')
    void save(lists.map((l, i) => {
      if (i === active) return { ...l, symbols: l.symbols.filter((s) => s !== symbol) }
      if (i === target) return { ...l, symbols: [...l.symbols.filter((s) => s !== symbol), symbol] }
      return l
    }))
  }

  return (
    <li
      ref={row}
      className={styles.row}
      data-tour={first ? 'watch-row' : undefined}
      aria-selected={selected}
      data-flash={flash}
      draggable={editable}
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <button type="button" className={styles.pick} onClick={onSelect}>
        <span className={styles.symbol}>
          {symbol}
          {traded?.symbols.has(symbol) && (
            <span className={styles.traded} title={`Our agent traded ${symbol} on ${shortSession(traded.session)}`}>
              <span className={styles.visuallyHidden}>, traded by our agent on {shortSession(traded.session)}</span>
            </span>
          )}
        </span>
        <span className={styles.meta}>
          <Chips symbol={symbol} ai={ai} />
          <span className={styles.name}>{info ? shortName(info.name) : ''}</span>
        </span>
      </button>
      <Sparkline values={spark} />
      <span className={styles.quote}>
        <span className={styles.ltp} data-stale={stale}>
          {q ? formatPrice(q.ltp) : MISSING}
        </span>
        <span className={styles.change} data-sign={pct === undefined ? 0 : Math.sign(pct)}>
          {pct === undefined ? MISSING : `${arrow(pct)} ${formatPercent(pct)}`}
        </span>
      </span>
      <span className={styles.hover}>
        <button type="button" className={styles.b} aria-label={`Buy ${symbol}`} onClick={() => onTrade('buy')}>B</button>
        <button type="button" className={styles.s} aria-label={`Sell ${symbol}`} onClick={() => onTrade('sell')}>S</button>
        <button type="button" className={styles.more} aria-label={`More for ${symbol}`} popoverTarget={menuId}>
          <MoreHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </span>
      <Popover id={menuId} label={`${symbol} menu`} className={styles.menu}>
        {editable && <button type="button" className={styles.menuItem} onClick={remove}>Remove</button>}
        {editable && lists.map((l, i) => i !== active && (
          <button key={l.name} type="button" className={styles.menuItem} onClick={() => moveTo(i)}>Move to {l.name}</button>
        ))}
        <Link className={styles.menuItem} to={`/symbol/${encodeURIComponent(symbol)}`}>Open symbol page</Link>
      </Popover>
    </li>
  )
}

function AddSymbol({ list, text, setText, onAdd }: { list: List; text: string; setText: (text: string) => void; onAdd: (symbol: string) => void }) {
  const [found, setFound] = useState<SymbolInfo[]>([])
  useEffect(() => {
    const q = text.trim()
    if (!q) return
    let current = true
    const timer = setTimeout(() => {
      searchSymbols(q).then((items) => current && setFound(items.filter((i) => !list.symbols.includes(i.symbol)).slice(0, 8))).catch(() => current && setFound([]))
    }, 100)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [text, list.symbols])
  function add(symbol: string) {
    setText('')
    setFound([])
    onAdd(symbol)
  }
  return (
    <div className={styles.add}>
      <input
        className={styles.filter}
        placeholder="Filter or add a symbol"
        aria-label="Filter or add a symbol"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && found[0] && add(found[0].symbol)}
      />
      {text.trim() && found.length > 0 && (
        <ul className={styles.suggestions} aria-label="Add to watchlist">
          {found.map((i) => (
            <li key={i.symbol}>
              <button type="button" onClick={() => add(i.symbol)}>
                <Plus size={14} aria-hidden="true" />
                <span className={styles.symbol}>{i.symbol}</span>
                <span className={styles.name}>{i.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Watchlist({ lists, active, onActive, selected, onSelect, onTrade, ai, traded, smart, onSmart, symbolLimit }: Props) {
  const smartList = smart === undefined ? undefined : ai.lists.find((l) => l.id === smart)
  const list = smartList ? { name: smartList.name, symbols: smartList.symbols } : (lists[active] ?? lists[0])
  const dragged = useRef<string>(undefined)
  const [renaming, setRenaming] = useState<number>()
  const [filter, setFilter] = useState('')

  useEffect(() => ensureSymbols([...lists.flatMap((l) => l.symbols), ...(smartList?.symbols ?? [])]), [lists, smartList])

  function addList() {
    if (lists.length >= MAX_LISTS) return toast(`At most ${MAX_LISTS} watchlists.`, 'error')
    const next = [...lists, { name: `Watchlist ${lists.length + 1}`, symbols: [] }]
    void save(next)
    onActive(next.length - 1)
  }
  function addSymbol(symbol: string) {
    if (list.symbols.length >= symbolLimit) {
      return toast(symbolLimit < MAX_SYMBOLS ? `Your plan keeps ${symbolLimit} symbols in a list; Pro keeps ${MAX_SYMBOLS}.` : `A watchlist holds at most ${MAX_SYMBOLS} symbols.`, 'error')
    }
    void save(lists.map((l, i) => (i === active ? { ...l, symbols: [...l.symbols, symbol] } : l)))
  }
  function removeList(index: number) {
    void save(lists.filter((_, i) => i !== index))
    onActive(0)
  }
  function rename(index: number, name: string) {
    setRenaming(undefined)
    const trimmed = name.trim()
    if (!trimmed || trimmed === lists[index].name) return
    void save(lists.map((l, i) => (i === index ? { ...l, name: trimmed } : l)))
  }
  function drop(onto: string) {
    if (smartList) return
    const from = dragged.current
    dragged.current = undefined
    if (!from || from === onto) return
    const symbols = list.symbols.filter((s) => s !== from)
    symbols.splice(symbols.indexOf(onto), 0, from)
    void save(lists.map((l, i) => (i === active ? { ...l, symbols } : l)))
  }
  function onKeys(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const at = list.symbols.indexOf(selected)
    const next = event.key === 'ArrowDown' ? Math.min(at + 1, list.symbols.length - 1) : Math.max(at - 1, 0)
    if (list.symbols[next]) onSelect(list.symbols[next])
  }

  const needle = smartList ? '' : filter.trim().toUpperCase()
  const shown = list.symbols.filter((s) => !needle || s.includes(needle))
  return (
    <section className={styles.panel} aria-label="Watchlist" onKeyDown={onKeys}>
      <div role="tablist" aria-label="Watchlists" className={styles.tabs}>
        {lists.map((l, i) =>
          renaming === i ? (
            <input
              key={l.name}
              className={styles.rename}
              defaultValue={l.name}
              maxLength={40}
              autoFocus
              aria-label="Watchlist name"
              onBlur={(e) => rename(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') rename(i, e.currentTarget.value)
                if (e.key === 'Escape') setRenaming(undefined)
              }}
            />
          ) : (
            <button
              key={l.name}
              type="button"
              role="tab"
              aria-selected={!smartList && i === active}
              className={styles.tab}
              onClick={() => {
                onSmart(undefined)
                onActive(i)
              }}
              onDoubleClick={() => setRenaming(i)}
              title="Double-click to rename"
            >
              {l.name}
            </button>
          ),
        )}
        {ai.lists.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={smart === l.id} aria-label={l.name} title={l.name} className={`${styles.tab} ${styles.smartTab}`} onClick={() => onSmart(l.id)}>
            {l.tab}
          </button>
        ))}
        <button type="button" className={styles.tabAdd} aria-label="New watchlist" onClick={addList}>
          <Plus size={14} aria-hidden="true" />
        </button>
        {lists.length > 1 && (
          <button type="button" className={styles.tabAdd} aria-label={`Delete ${list.name}`} onClick={() => removeList(active)}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      {smartList ? (
        <p className={styles.smartNote}>{smartList.name}: read-only, from today's {smartList.id === 'moves' ? 'big-move alerts' : 'Morning Edge'}. AI predictions, not advice.</p>
      ) : (
        <AddSymbol list={list} text={filter} setText={setFilter} onAdd={addSymbol} />
      )}
      {list.symbols.length === 0 ? (
        <p className={styles.empty}>{smartList ? smartList.empty : 'Add symbols with / or the search box.'}</p>
      ) : (
        <ul className={styles.rows} aria-label={list.name}>
          {shown.map((symbol, i) => (
            <Row
              key={symbol}
              first={i === 0}
              symbol={symbol}
              selected={symbol === selected}
              lists={lists}
              active={active}
              ai={ai}
              traded={traded}
              editable={!smartList}
              onSelect={() => onSelect(symbol)}
              onTrade={(side) => onTrade(symbol, side)}
              onDragStart={() => (dragged.current = symbol)}
              onDrop={() => drop(symbol)}
            />
          ))}
        </ul>
      )}
      {smartList && smartList.locked > 0 && (
        <Link to="/pricing" className={styles.locked}>
          <Lock size={12} strokeWidth={2} aria-hidden="true" />
          See all {smartList.symbols.length + smartList.locked} {smartList.name.toLowerCase()} with Pro
        </Link>
      )}
    </section>
  )
}
