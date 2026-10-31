// UI-SPEC 7.2 Terminal: watchlist, chart, order ticket, depth and the dock. The selected symbol
// lives in the URL (`/?s=RELIANCE`). Phones show the list, then one symbol with a Buy and Sell
// footer that opens the ticket as a sheet (6.3); tablets open the watchlist as a drawer (6.2).

import { ArrowLeft, List } from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { DepthLadder } from '../components/DepthLadder.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Modal } from '../components/Modal.tsx'
import { useSelectedAccountId } from '../data/accounts.ts'
import type { Side } from '../data/contract.ts'
import { holdings, positions, useDerived, useTopics, useValue } from '../data/live.ts'
import { loadWatchlists, watchlists } from '../data/watchlists.ts'
import { isTyping } from '../shell/shortcuts.tsx'
import { ChartPanel } from './ChartPanel.tsx'
import { Dock, type DockTab } from './Dock.tsx'
import { OrderTicket } from './OrderTicket.tsx'
import { Watchlist } from './Watchlist.tsx'
import styles from './Terminal.module.css'

const FALLBACK_SYMBOL = 'RELIANCE'

function useMedia(query: string): boolean {
  const media = useMemo(() => matchMedia(query), [query])
  return useSyncExternalStore(
    (l) => {
      media.addEventListener('change', l)
      return () => media.removeEventListener('change', l)
    },
    () => media.matches,
  )
}

export function Terminal() {
  const [params, setParams] = useSearchParams()
  const lists = useValue(watchlists)
  const [listsFailed, setListsFailed] = useState(false)
  const [activeList, setActiveList] = useState(0)
  const [side, setSide] = useState<Side>('buy')
  const [focusN, setFocusN] = useState(0)
  const [picked, setPicked] = useState<{ price: number; n: number }>()
  const [dockTab, setDockTab] = useState<DockTab>('positions')
  const [drawer, setDrawer] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [depthOpen, setDepthOpen] = useState(false)
  const phone = useMedia('(max-width: 767px)')
  const accountId = useSelectedAccountId()
  // Positions and holdings change on every tick; only their symbols matter here.
  const held = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId).map((p) => p.symbol).join(','))
  const carried = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).map((h) => h.symbol).join(','))

  const fromUrl = params.get('s')
  const symbol = fromUrl ?? lists?.[activeList]?.symbols[0] ?? FALLBACK_SYMBOL

  useEffect(() => {
    if (lists) return
    loadWatchlists().catch(() => setListsFailed(true))
  }, [lists])

  // The palette's Buy and Sell actions arrive as navigation state.
  const location = useLocation()
  const [seenNavigation, setSeenNavigation] = useState<string>()
  if (location.key !== seenNavigation) {
    setSeenNavigation(location.key)
    const wanted = (location.state as { side?: Side } | null)?.side
    if (wanted === 'buy' || wanted === 'sell') {
      setSide(wanted)
      setFocusN((n) => n + 1)
      if (phone) setSheet(true)
    }
  }

  // UI-SPEC 11: quotes for every list, position and holding, so switching lists is instant.
  const watched = useMemo(
    () => new Set([...(lists ?? []).flatMap((l) => l.symbols), ...held.split(','), ...carried.split(','), symbol].filter(Boolean)),
    [lists, held, carried, symbol],
  )
  useTopics([...[...watched].sort().map((s) => `quote:${s}`), `depth:${symbol}`, 'news'])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (key !== 'b' && key !== 's') return
      event.preventDefault()
      setSide(key === 'b' ? 'buy' : 'sell')
      setFocusN((n) => n + 1)
      if (phone) setSheet(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phone])

  function select(next: string) {
    setParams({ s: next })
    setDrawer(false)
  }
  function trade(next: string, nextSide: Side) {
    select(next)
    setSide(nextSide)
    setFocusN((n) => n + 1)
    if (phone) setSheet(true)
  }

  if (listsFailed) {
    return <ErrorState message="Could not load your watchlists." onRetry={() => { setListsFailed(false); void loadWatchlists().catch(() => setListsFailed(true)) }} />
  }

  const watchlist = lists && (
    <Watchlist lists={lists} active={Math.min(activeList, lists.length - 1)} onActive={setActiveList} selected={symbol} onSelect={select} onTrade={trade} />
  )
  const ticket = (
    <OrderTicket
      key={symbol}
      symbol={symbol}
      side={side}
      onSide={setSide}
      pickedPrice={picked}
      focusN={focusN}
      onPlaced={() => {
        setDockTab('orders')
        setSheet(false)
      }}
    />
  )
  const pickPrice = (price: number) => setPicked((p) => ({ price, n: (p?.n ?? 0) + 1 }))

  if (phone) {
    if (!fromUrl) return <div className={styles.phoneList}>{watchlist}</div>
    return (
      <div className={styles.phoneSymbol}>
        <Button variant="ghost" size={28} className={styles.back} onClick={() => setParams({})}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          Watchlist
        </Button>
        <div className={styles.phoneChart}>
          <ChartPanel symbol={symbol} accountId={accountId} />
        </div>
        <details className={styles.phoneDepth} open={depthOpen} onToggle={(e) => setDepthOpen(e.currentTarget.open)}>
          <summary>Market depth</summary>
          <DepthLadder symbol={symbol} onPrice={pickPrice} />
        </details>
        <div className={styles.phoneFooter}>
          <Button variant="buy" size={40} onClick={() => { setSide('buy'); setSheet(true) }}>Buy</Button>
          <Button variant="sell" size={40} onClick={() => { setSide('sell'); setSheet(true) }}>Sell</Button>
        </div>
        <Modal open={sheet} title={`${side === 'buy' ? 'Buy' : 'Sell'} ${symbol}`} onClose={() => setSheet(false)}>
          {ticket}
        </Modal>
      </div>
    )
  }

  return (
    <div className={styles.terminal}>
      <div className={styles.watchlist} data-open={drawer}>{watchlist}</div>
      {drawer && <button type="button" className={styles.scrim} aria-label="Close watchlist" onClick={() => setDrawer(false)} />}
      <div className={styles.chart}>
        <ChartPanel
          symbol={symbol}
          accountId={accountId}
          toolbarExtra={
            <button type="button" className={styles.drawerButton} aria-label="Watchlist" onClick={() => setDrawer(true)}>
              <List size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          }
        />
      </div>
      <aside className={styles.rail} aria-label="Trade">
        {ticket}
        <div className={styles.depth}>
          <h2 className={styles.panelTitle}>Market depth</h2>
          <DepthLadder symbol={symbol} onPrice={pickPrice} />
        </div>
      </aside>
      <div className={styles.dock}>
        <Dock accountId={accountId} tab={dockTab} onTab={setDockTab} watched={watched} />
      </div>
    </div>
  )
}
