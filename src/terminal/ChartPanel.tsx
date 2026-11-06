// UI-SPEC 7.2 chart header and chart: symbol, hero price, change, interval switch (keys 1 to 6), indicators and
// drawing tools, the hovered bar's OHLCV over the chart, and the orders on it as marks that explain themselves
// (D-99). Shared with the symbol page.

import { ChartLine, PenLine } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Digits } from '../components/Digits.tsx'
import { Popover } from '../components/Popover.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { Bar, Interval } from '../data/contract.ts'
import { orders, useDerived, useQuote } from '../data/live.ts'
import { fetchTrades } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { arrow, formatChange, formatPercent, formatPrice, formatShare, formatTime, formatVolume, MISSING } from '../format.ts'
import { changePct } from '../shell/Indicators.tsx'
import { isTyping } from '../shell/shortcuts.tsx'
import { rangePlace, type EdgeRank } from './ai.ts'
import { DRAWINGS, INDICATORS, type ChartHandle, type ChartMark, type ChartState, type Levels, type MarkSpot } from './chartTools.ts'
import { marksFromFills, markTitle, shortSession } from './trail.ts'
import styles from './ChartPanel.module.css'

const Chart = lazy(() => import('./Chart.tsx'))

const INTERVALS: Interval[] = ['1m', '5m', '15m', '1h', '1d', '1w']
const INTERVAL_LABEL: Record<Interval, string> = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '1d': '1D', '1w': '1W' }
// A card this close to the pane's right edge opens to the mark's left instead.
const CARD_ROOM = 320

function Ohlcv({ bar }: { bar: Bar }) {
  const cell = (label: string, value: string) => (
    <span className={styles.ohlcv}>
      <span className={styles.ohlcvLabel}>{label}</span>
      {value}
    </span>
  )
  return (
    <div className={styles.ohlcvRow} aria-label="Hovered candle">
      {cell('O', formatPrice(bar.o))}
      {cell('H', formatPrice(bar.h))}
      {cell('L', formatPrice(bar.l))}
      {cell('C', formatPrice(bar.c))}
      {cell('V', formatVolume(bar.v))}
    </div>
  )
}

/** UI-SPEC 7.2a: where the last price sits between today's low and high. */
function DayRange({ low, high, ltp }: { low: number; high: number; ltp: number }) {
  const at = high > low ? ((ltp - low) / (high - low)) * 100 : 50
  return (
    <span className={styles.range} aria-label={`Day range ${formatPrice(low)} to ${formatPrice(high)}`}>
      <span className={styles.rangeEnd}>{formatPrice(low)}</span>
      <span className={styles.rangeBar} aria-hidden="true">
        <span className={styles.rangeMark} style={{ left: `${Math.min(100, Math.max(0, at))}%` }} />
      </span>
      <span className={styles.rangeEnd}>{formatPrice(high)}</span>
    </span>
  )
}

/** The stock's place in a Morning Edge, named with its session when that is not today's (D-59, D-88). */
export type EdgeBadge = EdgeRank & { session: string; today: boolean }

function EdgeLine({ edge }: { edge: EdgeBadge }) {
  const when = edge.today ? "Today's Morning Edge" : `${shortSession(edge.session)} Morning Edge`
  const money = edge.weight === undefined ? '' : `, ${formatShare(edge.weight)} of the ${edge.side}s' money`
  const words = `${when}: likely ${edge.side} ${edge.rank} of ${edge.of}, a ${formatShare(edge.chance)} chance to beat the 500 most traded stocks${money}. AI prediction, not advice.`
  return (
    <p className={styles.edge} title={words}>
      <span className={styles.edgeChip} data-side={edge.side}>Likely {edge.side} {edge.rank} of {edge.of}</span>
      <span className={styles.edgeWords}>
        <span className={styles.visuallyHidden}>{words}</span>
        <span aria-hidden="true">{when} · {formatShare(edge.chance, 0)} chance to beat the 500</span>
      </span>
    </p>
  )
}

type HeaderProps = { symbol: string; band?: Levels['band']; edge?: EdgeBadge; children?: ReactNode }

export function ChartHeader({ symbol, band, edge, children }: HeaderProps) {
  const info = useSymbolInfo(symbol)
  const q = useQuote(symbol)
  const pct = q && changePct(q.ltp, q.prevClose)
  const sign = pct === undefined ? 0 : Math.sign(pct)
  return (
    <div className={styles.header}>
      <div className={styles.identity}>
        <h2 className={styles.symbol}>{symbol}</h2>
        <span className={styles.name}>{info?.name ?? ''}</span>
      </div>
      {children}
      <div className={styles.quote}>
        <span className={styles.hero} data-delayed={q?.delayed ?? false}>{q ? <Digits text={formatPrice(q.ltp)} value={q.ltp} /> : MISSING}</span>
        <span className={styles.change} data-sign={sign}>
          {q && pct !== undefined ? `${arrow(pct)} ${formatChange(q.ltp - q.prevClose)} (${formatPercent(pct)})`.trim() : MISSING}
        </span>
        {q && q.high >= q.low && q.high > 0 && <DayRange low={q.low} high={q.high} ltp={q.ltp} />}
        {q && band && <span className={styles.place}>{rangePlace(q.ltp, band)}</span>}
        {edge && <EdgeLine edge={edge} />}
      </div>
    </div>
  )
}

/** The card a mark opens beside itself: what the order did and, for the agent's, why. */
function MarkCard({ spot, width, children }: { spot: MarkSpot; width: number; children: ReactNode }) {
  const left = spot.x + CARD_ROOM > width
  return (
    <div
      className={styles.card}
      role="status"
      style={{ left: left ? undefined : spot.x + 18, right: left ? width - spot.x + 18 : undefined, top: Math.max(8, spot.y - 20) }}
    >
      {children}
    </div>
  )
}

/** UI-SPEC 7.2 trade markers: this account's own fills on the stock, one mark per order. */
function useOwnMarks(accountId: string | undefined, symbol: string): ChartMark[] {
  const filled = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId && o.symbol === symbol).map((o) => `${o.id}:${o.filledQty}`).join(','))
  const fills = useRequest(accountId ? `own-fills|${accountId}|${symbol}|${filled}` : undefined, () => fetchTrades({ account: accountId!, symbol }))
  return useMemo(
    () =>
      marksFromFills(fills.data?.items ?? []).map((m) => {
        const title = markTitle(m)
        return { id: `you-${m.orderId}`, who: 'you', side: m.side, opens: m.opens, t: m.t, price: m.price, label: `You ${title[0].toLowerCase()}${title.slice(1)}, ${formatTime(m.t)}` }
      }),
    [fills.data],
  )
}

type PanelProps = {
  symbol: string
  accountId: string | undefined
  toolbarExtra?: ReactNode
  levels?: Levels
  edge?: EdgeBadge
  marks?: ChartMark[]
  /** What a mark's card says; without it the card reads the mark's label. */
  explain?: (mark: ChartMark) => ReactNode
  /** Under the chart: the cockpit's Ask bar. */
  footer?: ReactNode
  /** Over the chart while it shows: the cockpit's word on where the agent traded. */
  hint?: ReactNode
  defaultInterval?: Interval
}

export function ChartPanel({ symbol, accountId, toolbarExtra, levels, edge, marks, explain, footer, hint, defaultInterval = '5m' }: PanelProps) {
  const [interval, setInterval] = useState<Interval>(defaultInterval)
  const [state, setState] = useState<{ key: string; state: ChartState }>()
  const key = `${symbol}|${interval}`
  const shown = state?.key === key ? state.state : 'loading'
  const onState = useCallback((next: ChartState, of: string) => setState({ key: of, state: next }), [])
  const [hovered, setHovered] = useState<Bar>()
  const [active, setActive] = useState<string[]>([])
  const [pointed, setPointed] = useState<{ mark: ChartMark; spot: MarkSpot; width: number }>()
  const own = useOwnMarks(accountId, symbol)
  const shownMarks = useMemo(() => [...(marks ?? []), ...own], [marks, own])
  const handle = useRef<ChartHandle>(null)
  const pane = useRef<HTMLDivElement>(null)
  const onHover = useCallback((bar: Bar | undefined) => setHovered(bar), [])
  const onIndicators = useCallback((names: string[]) => setActive(names), [])
  const onMark = useCallback(
    (mark: ChartMark | undefined, spot?: MarkSpot) => setPointed(mark && spot ? { mark, spot, width: pane.current?.clientWidth ?? 0 } : undefined),
    [],
  )

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      if (event.key === 'Escape') setPointed(undefined)
      const n = Number(event.key)
      if (n >= 1 && n <= INTERVALS.length) setInterval(INTERVALS[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const card = pointed && shownMarks.some((m) => m.id === pointed.mark.id) ? pointed : undefined
  return (
    <section className={styles.panel} aria-label="Chart">
      <ChartHeader symbol={symbol} band={levels?.band} edge={edge}>
        <div className={styles.toolbar}>
          <div role="radiogroup" aria-label="Interval" className={styles.intervals}>
            {INTERVALS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={i === interval} className={styles.interval} onClick={() => setInterval(i)}>
                {INTERVAL_LABEL[i]}
              </button>
            ))}
          </div>
          <button type="button" className={styles.tool} popoverTarget="chart-indicators" aria-label="Indicators">
            <ChartLine size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <Popover id="chart-indicators" label="Indicators" className={styles.menu}>
            {INDICATORS.map((i) => (
              <label key={i.name} className={styles.menuItem}>
                <input type="checkbox" checked={active.includes(i.name)} onChange={() => handle.current?.toggleIndicator(i.name)} />
                {i.label}
              </label>
            ))}
          </Popover>
          <button type="button" className={styles.tool} popoverTarget="chart-drawings" aria-label="Drawing tools">
            <PenLine size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <Popover id="chart-drawings" label="Drawing tools" className={styles.menu}>
            {DRAWINGS.map((d) => (
              <button
                key={d.name}
                type="button"
                className={styles.menuItem}
                onClick={() => {
                  document.getElementById('chart-drawings')?.hidePopover()
                  handle.current?.draw(d.name)
                }}
              >
                {d.label}
              </button>
            ))}
            <p className={styles.menuNote}>Right-click a drawing to remove it.</p>
          </Popover>
          {toolbarExtra}
        </div>
      </ChartHeader>
      <div ref={pane} className={styles.chart}>
        <Suspense fallback={<div className={styles.cover}><Skeleton rows={6} /></div>}>
          <Chart
            ref={handle}
            symbol={symbol}
            interval={interval}
            onHover={onHover}
            onIndicators={onIndicators}
            onState={onState}
            marks={shownMarks}
            onMark={onMark}
            levels={levels}
          />
        </Suspense>
        {hovered && <Ohlcv bar={hovered} />}
        {card && (
          <MarkCard spot={card.spot} width={card.width}>
            {explain?.(card.mark) ?? <p>{card.mark.label}</p>}
          </MarkCard>
        )}
        {shown === 'ready' && hint && <div className={styles.hint}>{hint}</div>}
        {shown === 'loading' && <div className={styles.cover}><Skeleton rows={6} /></div>}
        {shown === 'empty' && <p className={`${styles.cover} ${styles.message}`}>No price history for this symbol yet.</p>}
        {shown === 'error' && <p className={`${styles.cover} ${styles.message}`}>The price history could not be loaded.</p>}
      </div>
      {footer}
    </section>
  )
}
