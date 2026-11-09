// UI-SPEC 7.7: symbols, pages and actions from one search box. Arrow keys move, Enter runs,
// Esc closes.

import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { selectAccount } from '../data/accounts.ts'
import type { SymbolInfo } from '../data/contract.ts'
import { accounts, useAll, useQuote, useValue } from '../data/live.ts'
import { searchSymbols } from '../data/symbols.ts'
import { formatPercent, formatPrice, MISSING } from '../format.ts'
import { applyTheme } from '../theme.ts'
import { changePct } from './Indicators.tsx'
import { paletteOpen } from './palette.ts'
import styles from './CommandPalette.module.css'

const SEARCH_DEBOUNCE_MS = 100

type Item = { id: string; section: 'Symbols' | 'Pages' | 'Actions'; label: string; run: () => void; symbol?: SymbolInfo }

const PAGES = [
  ['Home', '/'],
  ['Cockpit', '/cockpit'],
  ['Markets', '/markets'],
  ['Orders', '/orders'],
  ['Portfolio', '/portfolio'],
  ['Morning Edge', '/predictions'],
  ['Morning Edge history', '/predictions/history'],
  ['Predictions in action', '/predictions/in-action'],
  ['Track record', '/track-record'],
  ['Your PolarBear', '/you'],
  ['Plans and credits', '/pricing'],
  ['Strategy Builder', '/strategies'],
  ['Research Desk', '/research'],
  ['Senior Trader', '/live-trading'],
  ['Trade check', '/trades'],
] as const

function SymbolRow({ info }: { info: SymbolInfo }) {
  const q = useQuote(info.symbol)
  const ltp = q?.ltp ?? info.ltp
  const prev = q?.prevClose ?? info.prevClose
  const pct = ltp !== undefined && prev !== undefined ? changePct(ltp, prev) : undefined
  return (
    <>
      <span className={styles.symbol}>{info.symbol}</span>
      <span className={styles.name}>{info.name}</span>
      <span className={styles.num}>{ltp === undefined ? MISSING : formatPrice(ltp)}</span>
      <span className={styles.num} data-sign={pct === undefined ? 0 : Math.sign(pct)}>{pct === undefined ? MISSING : formatPercent(pct)}</span>
    </>
  )
}

export function CommandPalette() {
  const open = useValue(paletteOpen)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className={styles.palette} aria-label="Command palette" onClose={() => paletteOpen.set(false)}>
      {open && <PaletteBody />}
    </dialog>
  )
}

function PaletteBody() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const list = useAll(accounts)
  const [text, setText] = useState('')
  const [found, setFound] = useState<SymbolInfo[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    const q = text.trim()
    if (!q) return
    let current = true
    const timer = setTimeout(() => {
      searchSymbols(q)
        .then((items) => current && setFound(items))
        .catch(() => current && setFound([]))
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [text])

  const close = () => paletteOpen.set(false)
  const go = (to: string, state?: { side?: 'buy' | 'sell'; ask?: boolean }) => {
    close()
    navigate(to, { state })
  }
  const selected = location.pathname === '/cockpit' ? params.get('s') : null
  const q = text.trim().toLowerCase()
  const matches = (label: string) => label.toLowerCase().includes(q)
  const items: Item[] = [
    ...(q ? found : []).map((info): Item => ({ id: `s:${info.symbol}`, section: 'Symbols', label: info.symbol, symbol: info, run: () => go(`/cockpit?s=${encodeURIComponent(info.symbol)}`) })),
    ...PAGES.filter(([label]) => matches(label)).map(([label, to]): Item => ({ id: `p:${to}`, section: 'Pages', label, run: () => go(to) })),
    ...[
      { id: 'a:ask', label: 'Ask PolarBear', run: () => go(selected ? `/cockpit?s=${encodeURIComponent(selected)}` : '/cockpit', { ask: true }) },
      ...(selected
        ? [
            { id: 'a:buy', label: `Buy ${selected}`, run: () => go(`/cockpit?s=${encodeURIComponent(selected)}`, { side: 'buy' }) },
            { id: 'a:sell', label: `Sell ${selected}`, run: () => go(`/cockpit?s=${encodeURIComponent(selected)}`, { side: 'sell' }) },
          ]
        : []),
      ...list.map((a) => ({ id: `a:acct:${a.id}`, label: `Switch account to ${a.name}`, run: () => { selectAccount(a.id); close() } })),
      ...(['dark', 'light', 'system'] as const).map((t) => ({ id: `a:theme:${t}`, label: `Switch theme to ${t}`, run: () => { applyTheme(t); close() } })),
    ]
      .filter((a) => matches(a.label))
      .map((a): Item => ({ ...a, section: 'Actions' })),
  ]
  const index = Math.min(active, Math.max(items.length - 1, 0))

  function onKey(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index + 1) % Math.max(items.length, 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index - 1 + items.length) % Math.max(items.length, 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      items[index]?.run()
    }
  }

  return (
    <div className={styles.body} onKeyDown={onKey}>
      <label className={styles.searchRow}>
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <input
          autoFocus
          className={styles.input}
          placeholder="Search symbols, pages and actions"
          aria-label="Search"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={items[index] ? `palette-${items[index].id}` : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setActive(0)
          }}
        />
      </label>
      <ul id="palette-results" role="listbox" aria-label="Results" className={styles.results}>
        {items.map((item, i) => (
          <li key={item.id} className={styles.group}>
            {(i === 0 || items[i - 1].section !== item.section) && <p className={styles.section}>{item.section}</p>}
            <div
              id={`palette-${item.id}`}
              role="option"
              aria-selected={i === index}
              className={item.symbol ? styles.symbolOption : styles.option}
              onPointerMove={() => setActive(i)}
              onClick={item.run}
            >
              {item.symbol ? <SymbolRow info={item.symbol} /> : item.label}
            </div>
          </li>
        ))}
        {items.length === 0 && <li className={styles.empty}>Nothing matches.</li>}
      </ul>
    </div>
  )
}
