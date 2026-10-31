// UI-SPEC 7.2 watchlist: list tabs, filter, rows with live price and change, B and S on hover,
// drag to reorder, remove and move between lists. Lists are saved through the engine.

import { MoreHorizontal, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { Popover } from '../components/Popover.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { SymbolInfo, Watchlist as List } from '../data/contract.ts'
import { isStale, session, useNow, useQuote, useValue } from '../data/live.ts'
import { ensureSymbols, searchSymbols, useSymbolInfo } from '../data/symbols.ts'
import { MAX_LISTS, MAX_SYMBOLS, saveWatchlists } from '../data/watchlists.ts'
import { arrow, formatPercent, formatPrice, MISSING } from '../format.ts'
import { changePct } from '../shell/Indicators.tsx'
import { useFlash } from './useFlash.ts'
import styles from './Watchlist.module.css'

type Props = {
  lists: List[]
  active: number
  onActive: (index: number) => void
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

function Row({ symbol, selected, lists, active, onSelect, onTrade, onDragStart, onDrop }: {
  symbol: string
  selected: boolean
  lists: List[]
  active: number
  onSelect: () => void
  onTrade: (side: 'buy' | 'sell') => void
  onDragStart: () => void
  onDrop: () => void
}) {
  const q = useQuote(symbol)
  const info = useSymbolInfo(symbol)
  const phase = useValue(session)?.phase
  const flash = useFlash(q?.ltp)
  const pct = q && changePct(q.ltp, q.prevClose)
  const now = useNow()
  const stale = isStale(q, phase, now)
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
      className={styles.row}
      aria-selected={selected}
      data-flash={flash}
      draggable
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <button type="button" className={styles.pick} onClick={onSelect}>
        <span className={styles.symbol}>{symbol}</span>
        <span className={styles.name}>{info?.name ?? ''}</span>
      </button>
      <span className={styles.ltp} data-stale={stale}>
        {q ? formatPrice(q.ltp) : MISSING}
        {q && stale && <span className={styles.staleTag}>stale</span>}
      </span>
      <span className={styles.change} data-sign={pct === undefined ? 0 : Math.sign(pct)}>
        {pct === undefined ? MISSING : `${arrow(pct)} ${formatPercent(pct)}`}
      </span>
      <span className={styles.hover}>
        <button type="button" className={styles.b} aria-label={`Buy ${symbol}`} onClick={() => onTrade('buy')}>B</button>
        <button type="button" className={styles.s} aria-label={`Sell ${symbol}`} onClick={() => onTrade('sell')}>S</button>
        <button type="button" className={styles.more} aria-label={`More for ${symbol}`} popoverTarget={menuId}>
          <MoreHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </span>
      <Popover id={menuId} label={`${symbol} menu`} className={styles.menu}>
        <button type="button" className={styles.menuItem} onClick={remove}>Remove</button>
        {lists.map((l, i) => i !== active && (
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

export function Watchlist({ lists, active, onActive, selected, onSelect, onTrade }: Props) {
  const list = lists[active] ?? lists[0]
  const dragged = useRef<string>(undefined)
  const [renaming, setRenaming] = useState<number>()
  const [filter, setFilter] = useState('')

  useEffect(() => ensureSymbols(lists.flatMap((l) => l.symbols)), [lists])

  function addList() {
    if (lists.length >= MAX_LISTS) return toast(`At most ${MAX_LISTS} watchlists.`, 'error')
    const next = [...lists, { name: `Watchlist ${lists.length + 1}`, symbols: [] }]
    void save(next)
    onActive(next.length - 1)
  }
  function addSymbol(symbol: string) {
    if (list.symbols.length >= MAX_SYMBOLS) return toast(`A watchlist holds at most ${MAX_SYMBOLS} symbols.`, 'error')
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

  const needle = filter.trim().toUpperCase()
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
              aria-selected={i === active}
              className={styles.tab}
              onClick={() => onActive(i)}
              onDoubleClick={() => setRenaming(i)}
              title="Double-click to rename"
            >
              {l.name}
            </button>
          ),
        )}
        <button type="button" className={styles.tabAdd} aria-label="New watchlist" onClick={addList}>
          <Plus size={14} aria-hidden="true" />
        </button>
        {lists.length > 1 && (
          <button type="button" className={styles.tabAdd} aria-label={`Delete ${list.name}`} onClick={() => removeList(active)}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <AddSymbol list={list} text={filter} setText={setFilter} onAdd={addSymbol} />
      {list.symbols.length === 0 ? (
        <p className={styles.empty}>Add symbols with / or the search box.</p>
      ) : (
        <ul className={styles.rows} aria-label={list.name}>
          {shown.map((symbol) => (
            <Row
              key={symbol}
              symbol={symbol}
              selected={symbol === selected}
              lists={lists}
              active={active}
              onSelect={() => onSelect(symbol)}
              onTrade={(side) => onTrade(symbol, side)}
              onDragStart={() => (dragged.current = symbol)}
              onDrop={() => drop(symbol)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
