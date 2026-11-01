// UI-SPEC 7.2 and 7.2a, the cockpit: the market pulse, watchlist, chart, order ticket, depth, the dock and the Ask
// PolarBear drawer. The selected symbol lives in the URL (`/?s=RELIANCE`). Phones show the list, then one symbol
// with a Buy and Sell footer that opens the ticket as a sheet (6.3); tablets open the watchlist as a drawer (6.2).

import { ArrowLeft, List } from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { DepthLadder } from '../components/DepthLadder.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Modal } from '../components/Modal.tsx'
import { useSelectedAccountId } from '../data/accounts.ts'
import { candleHistory } from '../data/candles.ts'
import type { Side } from '../data/contract.ts'
import { holdings, orders, positions, useDerived, useIstDay, useNow, useTopics, useValue } from '../data/live.ts'
import { fetchAnalysis } from '../data/models.ts'
import { billing } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { loadWatchlists, MAX_SYMBOLS, watchlists } from '../data/watchlists.ts'
import { isTyping } from '../shell/shortcuts.tsx'
import { firstRun, startTour, tourOpen } from '../shell/Tour.tsx'
import { istDate, nextHourRange, previousDay, rankWords, type SmartList } from './ai.ts'
import { AskDrawer, suggestions } from './AskDrawer.tsx'
import { ChartPanel } from './ChartPanel.tsx'
import type { Levels } from './chartTools.ts'
import { Dock, type DockTab } from './Dock.tsx'
import { OrderTicket } from './OrderTicket.tsx'
import { Pulse } from './Pulse.tsx'
import { useCockpitAi } from './useAi.ts'
import { Watchlist } from './Watchlist.tsx'
import styles from './Terminal.module.css'

const FALLBACK_SYMBOL = 'RELIANCE'
const WIDTH_KEY = 'pb-watch-width'
const MIN_WIDTH = 240
const MAX_WIDTH = 420
const DEFAULT_WIDTH = 296
// An analysis older than its hour says nothing about the next one (D-61).
const ANALYSIS_FRESH_MS = 3_600_000

function rememberedWidth(): number {
  const n = Number(localStorage.getItem(WIDTH_KEY))
  return n >= MIN_WIDTH && n <= MAX_WIDTH ? n : DEFAULT_WIDTH
}

/** UI-SPEC 7.2a: the previous session's levels from the daily bars, and core's next-hour range for the selected symbol. */
function useLevels(symbol: string): Levels {
  const day = useIstDay()
  const now = useNow()
  const daily = useRequest(`daily|${symbol}|${day}`, () => candleHistory(symbol, '1d'))
  const analysis = useRequest(`analysis|${symbol}`, () => fetchAnalysis(symbol))
  const ready = analysis.data?.state === 'ready' ? analysis.data.analysis : undefined
  const fresh = ready && ready.asofT !== undefined && now - ready.asofT < ANALYSIS_FRESH_MS ? ready : undefined
  return useMemo(() => ({ previous: daily.data && previousDay(daily.data.bars, istDate(day)), band: nextHourRange(fresh) }), [daily.data, day, fresh])
}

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
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [depthOpen, setDepthOpen] = useState(false)
  const [smart, setSmart] = useState<SmartList['id']>()
  const [ask, setAsk] = useState<{ open: boolean; seed?: string }>({ open: false })
  const [width, setWidth] = useState(rememberedWidth)
  const phone = useMedia('(max-width: 767px)')
  const accountId = useSelectedAccountId()
  const ai = useCockpitAi()
  const wallet = useValue(billing)
  const first = useValue(firstRun)
  const touring = useValue(tourOpen)
  const ordersToday = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId).length)
  // Positions and holdings change on every tick; only their symbols matter here.
  const held = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId).map((p) => p.symbol).join(','))
  const carried = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).map((h) => h.symbol).join(','))

  const fromUrl = params.get('s')
  const symbol = fromUrl ?? lists?.[activeList]?.symbols[0] ?? FALLBACK_SYMBOL
  const levels = useLevels(symbol)

  // D-68: right after onboarding, once the shell tour is done, coach a first paper trade.
  useEffect(() => {
    if (first && !touring && lists && ordersToday === 0 && !phone) startTour('trade', { once: true })
  }, [first, touring, lists, ordersToday, phone])

  useEffect(() => {
    if (lists) return
    loadWatchlists().catch(() => setListsFailed(true))
  }, [lists])

  // The palette's Buy, Sell and Ask actions arrive as navigation state.
  const location = useLocation()
  const [seenNavigation, setSeenNavigation] = useState<string>()
  if (location.key !== seenNavigation) {
    setSeenNavigation(location.key)
    const state = location.state as { side?: Side; ask?: boolean } | null
    const wanted = state?.side
    if (wanted === 'buy' || wanted === 'sell') {
      setSide(wanted)
      setFocusN((n) => n + 1)
      if (phone) setSheet(true)
    }
    if (state?.ask) setAsk({ open: true })
  }

  // UI-SPEC 11: quotes for every list, position and holding, so switching lists is instant.
  const smartSymbols = ai.lists.find((l) => l.id === smart)?.symbols.join(',') ?? ''
  const watched = useMemo(
    () => new Set([...(lists ?? []).flatMap((l) => l.symbols), ...held.split(','), ...carried.split(','), ...smartSymbols.split(','), symbol].filter(Boolean)),
    [lists, held, carried, smartSymbols, symbol],
  )
  useTopics([...[...watched].sort().map((s) => `quote:${s}`), `depth:${symbol}`, 'news', 'edge', 'alerts'])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (key === 'a') {
        event.preventDefault()
        setAsk({ open: true })
        return
      }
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
    setDrawerOpen(false)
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

  // Smart lists bring their own symbols, so their quotes are followed too.
  const watchlist = lists && (
    <Watchlist
      lists={lists}
      active={Math.min(activeList, lists.length - 1)}
      onActive={setActiveList}
      selected={symbol}
      onSelect={select}
      onTrade={trade}
      ai={ai}
      smart={smart}
      onSmart={setSmart}
      symbolLimit={wallet?.limits.symbolsPerList ?? MAX_SYMBOLS}
    />
  )
  const openAsk = () => setAsk({ open: true, seed: suggestions(symbol)[0] })
  const rank = ai.ranks.get(symbol)
  const why = rank && rankWords(rank)
  const drawer = <AskDrawer symbol={symbol} open={ask.open} seed={ask.seed} onClose={() => setAsk({ open: false })} />

  function resizeStart(event: ReactPointerEvent) {
    const from = { x: event.clientX, w: width }
    const target = event.currentTarget as HTMLElement
    target.setPointerCapture(event.pointerId)
    let latest = width
    const move = (e: PointerEvent) => {
      latest = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, from.w + e.clientX - from.x))
      setWidth(latest)
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      localStorage.setItem(WIDTH_KEY, String(latest))
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }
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
    if (!fromUrl) {
      return (
        <div className={styles.phoneList}>
          <Pulse />
          {watchlist}
        </div>
      )
    }
    return (
      <div className={styles.phoneSymbol}>
        <Button variant="ghost" size={28} className={styles.back} onClick={() => setParams({})}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          Watchlist
        </Button>
        <div className={styles.phoneChart}>
          <ChartPanel symbol={symbol} accountId={accountId} levels={levels} why={why} onAsk={openAsk} />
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
        {drawer}
      </div>
    )
  }

  return (
    <div className={styles.terminal} style={{ '--watch-width': `${width}px` } as CSSProperties}>
      <Pulse />
      <div className={styles.watchlist} data-open={drawerOpen}>
        {watchlist}
        <div className={styles.resize} role="separator" aria-orientation="vertical" aria-label="Resize watchlist" onPointerDown={resizeStart} />
      </div>
      {drawerOpen && <button type="button" className={styles.scrim} aria-label="Close watchlist" onClick={() => setDrawerOpen(false)} />}
      <div className={styles.chart}>
        <ChartPanel
          symbol={symbol}
          accountId={accountId}
          levels={levels}
          why={why}
          onAsk={openAsk}
          toolbarExtra={
            <button type="button" className={styles.drawerButton} aria-label="Watchlist" onClick={() => setDrawerOpen(true)}>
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
        <Dock accountId={accountId} tab={dockTab} onTab={setDockTab} watched={watched} alerts={ai.alerts} delayedMinutes={ai.delayedMinutes} />
      </div>
      {drawer}
    </div>
  )
}
