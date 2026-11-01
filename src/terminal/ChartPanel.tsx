// UI-SPEC 7.2 chart header and chart: symbol, hero price, change, the hovered bar's OHLCV,
// interval switch (keys 1 to 6), indicators and drawing tools. Shared with the symbol page.

import { ChartLine, Microscope, PenLine } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Digits } from '../components/Digits.tsx'
import { Popover } from '../components/Popover.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { Bar, Interval } from '../data/contract.ts'
import { orders, useAll, useQuote } from '../data/live.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { arrow, formatChange, formatPercent, formatPrice, formatVolume, MISSING } from '../format.ts'
import { changePct } from '../shell/Indicators.tsx'
import { isTyping } from '../shell/shortcuts.tsx'
import { rangePlace } from './ai.ts'
import { DRAWINGS, INDICATORS, type ChartHandle, type ChartState, type Levels } from './chartTools.ts'
import styles from './ChartPanel.module.css'

const Chart = lazy(() => import('./Chart.tsx'))

const INTERVALS: Interval[] = ['1m', '5m', '15m', '1h', '1d', '1w']
const INTERVAL_LABEL: Record<Interval, string> = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '1d': '1D', '1w': '1W' }

function Ohlcv({ bar }: { bar: Bar | undefined }) {
  const cell = (label: string, value: string) => (
    <span className={styles.ohlcv}>
      <span className={styles.ohlcvLabel}>{label}</span>
      {value}
    </span>
  )
  return (
    <div className={styles.ohlcvRow} aria-label="Hovered candle">
      {cell('O', bar ? formatPrice(bar.o) : MISSING)}
      {cell('H', bar ? formatPrice(bar.h) : MISSING)}
      {cell('L', bar ? formatPrice(bar.l) : MISSING)}
      {cell('C', bar ? formatPrice(bar.c) : MISSING)}
      {cell('V', bar ? formatVolume(bar.v) : MISSING)}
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

type HeaderProps = { symbol: string; band?: Levels['band']; why?: string; onAsk?: () => void; children?: ReactNode }

export function ChartHeader({ symbol, band, why, onAsk, children }: HeaderProps) {
  const info = useSymbolInfo(symbol)
  const q = useQuote(symbol)
  const pct = q && changePct(q.ltp, q.prevClose)
  const sign = pct === undefined ? 0 : Math.sign(pct)
  return (
    <div className={styles.header}>
      <div className={styles.title}>
        <h2 className={styles.symbol}>{symbol}</h2>
        <span className={styles.name}>{info?.name ?? ''}</span>
      </div>
      <span className={styles.hero} data-delayed={q?.delayed ?? false}>{q ? <Digits text={formatPrice(q.ltp)} value={q.ltp} /> : MISSING}</span>
      <span className={styles.change} data-sign={sign}>
        {q && pct !== undefined ? `${arrow(pct)} ${formatChange(q.ltp - q.prevClose)} (${formatPercent(pct)})` : MISSING}
      </span>
      {q && q.high >= q.low && q.high > 0 && <DayRange low={q.low} high={q.high} ltp={q.ltp} />}
      {q && band && <span className={styles.place}>{rangePlace(q.ltp, band)}</span>}
      {why && <p className={styles.why}>{why}</p>}
      {onAsk && (
        <button type="button" className={styles.ask} onClick={onAsk}>
          <Microscope size={14} strokeWidth={1.5} aria-hidden="true" />
          Ask about {symbol}
        </button>
      )}
      {children}
    </div>
  )
}

type PanelProps = { symbol: string; accountId: string | undefined; toolbarExtra?: ReactNode; levels?: Levels; why?: string; onAsk?: () => void }

export function ChartPanel({ symbol, accountId, toolbarExtra, levels, why, onAsk }: PanelProps) {
  const [interval, setInterval] = useState<Interval>('5m')
  const [state, setState] = useState<{ key: string; state: ChartState }>()
  const key = `${symbol}|${interval}`
  const shown = state?.key === key ? state.state : 'loading'
  const onState = useCallback((next: ChartState, of: string) => setState({ key: of, state: next }), [])
  const [hovered, setHovered] = useState<Bar>()
  const [active, setActive] = useState<string[]>([])
  const handle = useRef<ChartHandle>(null)
  const onHover = useCallback((bar: Bar | undefined) => setHovered(bar), [])
  const onIndicators = useCallback((names: string[]) => setActive(names), [])
  const fillsKey = useAll(orders)
    .filter((o) => o.accountId === accountId && o.symbol === symbol)
    .map((o) => `${o.id}:${o.filledQty}`)
    .join(',')

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const n = Number(event.key)
      if (n >= 1 && n <= INTERVALS.length) setInterval(INTERVALS[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <section className={styles.panel} aria-label="Chart">
      <ChartHeader symbol={symbol} band={levels?.band} why={why} onAsk={onAsk}>
        <div className={styles.toolbar}>
          <Ohlcv bar={hovered} />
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
                <input
                  type="checkbox"
                  checked={active.includes(i.name)}
                  onChange={() => handle.current?.toggleIndicator(i.name)}
                />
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
      <div className={styles.chart}>
        <Suspense fallback={<div className={styles.cover}><Skeleton rows={6} /></div>}>
          <Chart
            ref={handle}
            symbol={symbol}
            interval={interval}
            accountId={accountId}
            onHover={onHover}
            onIndicators={onIndicators}
            onState={onState}
            fillsKey={fillsKey}
            levels={levels}
          />
        </Suspense>
        {shown === 'loading' && <div className={styles.cover}><Skeleton rows={6} /></div>}
        {shown === 'empty' && <p className={`${styles.cover} ${styles.message}`}>No price history for this symbol yet.</p>}
        {shown === 'error' && <p className={`${styles.cover} ${styles.message}`}>The price history could not be loaded.</p>}
      </div>
    </section>
  )
}
