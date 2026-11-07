// UI-SPEC 7.2 and 7.2a, the cockpit: watchlist, the big chart with what our AI did on it (D-99) and the Ask bar at its
// foot (D-100), the ticket with the open positions, and the deck with the live tape (D-101); the session band sits
// above every page. The selected symbol lives in the URL (`/cockpit?s=RELIANCE`). Phones show the list, then one symbol with
// a Buy and Sell footer that opens the ticket as a sheet (6.3); tablets open the watchlist as a drawer (6.2).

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
import { holdings, istDayStart, news, orders, positions, session, useDerived, useIstDay, useNow, useTopics, useValue } from '../data/live.ts'
import { sessionTone } from '../data/clock.ts'
import type { AgentDay } from '../data/contract.ts'
import { fetchAnalysis } from '../data/models.ts'
import { billing } from '../data/platform.ts'
import { fetchAgentDay, MAIN_AGENT } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { loadWatchlists, MAX_SYMBOLS, watchlists } from '../data/watchlists.ts'
import { formatTime } from '../format.ts'
import { isTyping } from '../shell/shortcuts.tsx'
import { firstRun, startTour, tourOpen } from '../shell/Tour.tsx'
import { edgeRanks, istDate, nextHourRange, previousDay, type SmartList } from './ai.ts'
import { AskBar } from './AskBar.tsx'
import { AskDrawer, suggestions, type AskStart } from './AskDrawer.tsx'
import { ChartPanel, type EdgeBadge } from './ChartPanel.tsx'
import type { ChartMark, Levels } from './chartTools.ts'
import { Dock, type DockTab } from './Dock.tsx'
import { OpenPositions } from './OpenPositions.tsx'
import { OrderTicket } from './OrderTicket.tsx'
import { Tape } from './Tape.tsx'
import { tapeItems } from './tape.ts'
import { markResult, markTitle, markWhy, shortSession, type Mark } from './trail.ts'
import { useCockpitAi } from './useAi.ts'
import { useAgentAccount, useAgentSession, useMarks } from './useTrail.ts'
import { Watchlist } from './Watchlist.tsx'
import styles from './Terminal.module.css'

const FALLBACK_SYMBOL = 'RELIANCE'
const WIDTH_KEY = 'pb-watch-width'
const MIN_WIDTH = 240
const MAX_WIDTH = 420
const DEFAULT_WIDTH = 288
// An analysis older than its hour says nothing about the next one (D-61).
const ANALYSIS_FRESH_MS = 3_600_000

function rememberedWidth(): number {
  const n = Number(localStorage.getItem(WIDTH_KEY))
  return n >= MIN_WIDTH && n <= MAX_WIDTH ? n : DEFAULT_WIDTH
}

/**
 * UI-SPEC 7.2a: the previous session's levels from the daily bars, and core's next-hour range for the selected symbol.
 * On a day the market does not open, "previous" is the session before the last one the chart shows.
 */
function useLevels(symbol: string): Levels {
  const day = useIstDay()
  const now = useNow()
  const phase = useValue(session)
  const closedDay = phase !== null && sessionTone(phase.phase, phase.nextChange, now) === 'closed'
  const daily = useRequest(`daily|${symbol}|${day}`, () => candleHistory(symbol, '1d'))
  const analysis = useRequest(`analysis|${symbol}`, () => fetchAnalysis(symbol))
  const ready = analysis.data?.state === 'ready' ? analysis.data.analysis : undefined
  const fresh = ready && ready.asofT !== undefined && now - ready.asofT < ANALYSIS_FRESH_MS ? ready : undefined
  return useMemo(() => {
    const bars = daily.data?.bars
    const last = bars?.at(-1)
    const before = closedDay && last ? istDate(last.t) : istDate(day)
    return { previous: bars && previousDay(bars, before), band: nextHourRange(fresh) }
  }, [daily.data, day, fresh, closedDay])
}

/** D-99: why the agent placed an order, from its journal for that session, read when a mark is opened. */
function AgentMarkCard({ mark }: { mark: Mark }) {
  const day = useRequest<AgentDay>(`agent-day|${mark.session}`, () => fetchAgentDay(MAIN_AGENT, mark.session))
  const order = day.data?.orders?.find((o) => o.symbol === mark.symbol)
  const why = day.data ? markWhy(mark, order, day.data) : undefined
  const result = markResult(order)
  return (
    <>
      <p className={styles.cardKicker}>Our Morning Edge agent · {shortSession(mark.session)}, {formatTime(mark.t).slice(0, 5)}</p>
      <p className={styles.cardTitle}>{markTitle(mark)}</p>
      {why && <p>{why}</p>}
      {!day.data && <p className={styles.cardQuiet}>{day.failed ? "The agent's journal could not be read." : "Reading the agent's journal"}</p>}
      {result && <p className={styles.cardResult} data-sign={Math.sign(order?.outcome?.net ?? 0)}>{result}</p>}
    </>
  )
}

const agentMark = (m: Mark): ChartMark => ({
  id: `agent-${m.orderId}`,
  who: 'agent',
  side: m.side,
  opens: m.opens,
  t: m.t,
  price: m.price,
  label: `Our agent ${markTitle(m)[0].toLowerCase()}${markTitle(m).slice(1)}, ${shortSession(m.session)} ${formatTime(m.t).slice(0, 5)}`,
})

/** The chart's word when the agent left this stock alone: which stocks it did trade, the person's own first (D-99). */
function TradedHint({ symbol, session, traded, watched, onSelect }: { symbol: string; session: string; traded: string[]; watched: Set<string>; onSelect: (s: string) => void }) {
  const yours = traded.filter((s) => watched.has(s) && s !== symbol)
  const shown = (yours.length > 0 ? yours : traded).slice(0, 3)
  return (
    <p>
      Our agent did not trade {symbol} on {shortSession(session)}. It traded {traded.length} stocks
      {yours.length > 0 ? ', from your watchlist ' : ', such as '}
      {shown.map((s, i) => (
        <span key={s}>
          {i > 0 && (i === shown.length - 1 ? ' and ' : ', ')}
          <button type="button" className={styles.hintLink} onClick={() => onSelect(s)}>{s}</button>
        </span>
      ))}
      .
    </p>
  )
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
  const [dockTab, setDockTab] = useState<DockTab>('tape')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [depthOpen, setDepthOpen] = useState(false)
  const [smart, setSmart] = useState<SmartList['id']>()
  const [ask, setAsk] = useState<{ open: boolean; seed?: string; start?: AskStart }>({ open: false })
  const [width, setWidth] = useState(rememberedWidth)
  const phone = useMedia('(max-width: 767px)')
  const accountId = useSelectedAccountId()
  const ai = useCockpitAi()
  const wallet = useValue(billing)
  const agentAccount = useAgentAccount()
  const agentSession = useAgentSession(agentAccount)
  const day = useIstDay()
  const items = useValue(news)
  const first = useValue(firstRun)
  const touring = useValue(tourOpen)
  const ordersToday = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId).length)
  // Positions and holdings change on every tick; only their symbols matter here.
  const held = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId).map((p) => p.symbol).join(','))
  const carried = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).map((h) => h.symbol).join(','))

  const fromUrl = params.get('s')
  const symbol = fromUrl ?? lists?.[activeList]?.symbols[0] ?? FALLBACK_SYMBOL
  const levels = useLevels(symbol)
  const marks = useMarks(agentAccount, symbol)
  const chartMarks = useMemo(() => marks.map(agentMark), [marks])
  const byId = useMemo(() => new Map(marks.map((m) => [`agent-${m.orderId}`, m])), [marks])
  const tradedSymbols = useMemo(() => [...new Set(agentSession.marks.map((m) => m.symbol))], [agentSession.marks])
  const traded = useMemo(() => (agentSession.session ? { symbols: new Set(tradedSymbols), session: agentSession.session } : undefined), [tradedSymbols, agentSession.session])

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
  const tapeLines = useMemo(
    () => tapeItems({ marks: agentSession.marks, journal: agentSession.journal, alerts: ai.alerts, news: items, watched }),
    [agentSession.marks, agentSession.journal, ai.alerts, items, watched],
  )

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
      traded={traded}
      smart={smart}
      onSmart={setSmart}
      symbolLimit={wallet?.limits.symbolsPerList ?? MAX_SYMBOLS}
    />
  )
  const openAsk = (question?: string) =>
    setAsk((a) => ({ open: true, seed: question ?? suggestions(symbol)[0], start: question ? { question, n: (a.start?.n ?? 0) + 1 } : undefined }))
  const edgeRank = ai.edge ? edgeRanks(ai.edge, ai.edge.session).get(symbol) : undefined
  const edge: EdgeBadge | undefined = edgeRank && ai.edge ? { ...edgeRank, session: ai.edge.session, today: ai.edge.session === istDate(day) } : undefined
  const drawer = <AskDrawer symbol={symbol} open={ask.open} seed={ask.seed} start={ask.start} onClose={() => setAsk({ open: false })} />
  const askBar = <AskBar symbol={symbol} drawerOpen={ask.open} onAsk={openAsk} />
  const explain = (mark: ChartMark) => {
    const m = byId.get(mark.id)
    return m ? <AgentMarkCard mark={m} /> : <p>{mark.label}</p>
  }
  const hint =
    agentSession.session && marks.length === 0 && tradedSymbols.length > 0 ? (
      <TradedHint symbol={symbol} session={agentSession.session} traded={tradedSymbols} watched={new Set(lists?.flatMap((l) => l.symbols))} onSelect={select} />
    ) : undefined
  const chartProps = { symbol, accountId, levels, edge, marks: chartMarks, explain, hint, footer: askBar, defaultInterval: '15m' } as const
  const tape = <Tape items={tapeLines} today={istDayStart(day)} onSelect={select} />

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
          <ChartPanel {...chartProps} />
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
      <div className={styles.watchlist} data-open={drawerOpen}>
        {watchlist}
        <div className={styles.resize} role="separator" aria-orientation="vertical" aria-label="Resize watchlist" onPointerDown={resizeStart} />
      </div>
      {drawerOpen && <button type="button" className={styles.scrim} aria-label="Close watchlist" onClick={() => setDrawerOpen(false)} />}
      <div className={styles.chart}>
        <ChartPanel
          {...chartProps}
          toolbarExtra={
            <button type="button" className={styles.drawerButton} aria-label="Watchlist" onClick={() => setDrawerOpen(true)}>
              <List size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          }
        />
      </div>
      <aside className={styles.rail} aria-label="Trade">
        <div className={styles.panel}>{ticket}</div>
        <div className={styles.panel}>
          <OpenPositions accountId={accountId} onSelect={select} onManage={() => setDockTab('positions')} />
        </div>
        <details className={`${styles.panel} ${styles.depth}`}>
          <summary>Market depth</summary>
          <DepthLadder symbol={symbol} onPrice={pickPrice} />
        </details>
      </aside>
      <div className={styles.dock}>
        <Dock accountId={accountId} tab={dockTab} onTab={setDockTab} tape={tape} />
      </div>
      {drawer}
    </div>
  )
}
