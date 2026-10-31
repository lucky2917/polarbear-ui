// UI-SPEC 7.2 chart header and chart: symbol, hero price, change, the hovered bar's OHLCV,
// interval switch (keys 1 to 6), indicators and drawing tools. Shared with the symbol page.

import { ChartLine, PenLine } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Popover } from '../components/Popover.tsx'
import type { Bar, Interval } from '../data/contract.ts'
import { orders, useAll, useQuote } from '../data/live.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { arrow, formatChange, formatPercent, formatPrice, formatVolume, MISSING } from '../format.ts'
import { changePct } from '../shell/Indicators.tsx'
import { isTyping } from '../shell/shortcuts.tsx'
import { DRAWINGS, INDICATORS, type ChartHandle } from './chartTools.ts'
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

export function ChartHeader({ symbol, children }: { symbol: string; children?: ReactNode }) {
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
      <span className={styles.hero} data-delayed={q?.delayed ?? false}>{q ? formatPrice(q.ltp) : MISSING}</span>
      <span className={styles.change} data-sign={sign}>
        {q && pct !== undefined ? `${arrow(pct)} ${formatChange(q.ltp - q.prevClose)} (${formatPercent(pct)})` : MISSING}
      </span>
      {children}
    </div>
  )
}

export function ChartPanel({ symbol, accountId, toolbarExtra }: { symbol: string; accountId: string | undefined; toolbarExtra?: ReactNode }) {
  const [interval, setInterval] = useState<Interval>('5m')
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
      <ChartHeader symbol={symbol}>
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
        <Suspense fallback={<div className={styles.loading} />}>
          <Chart ref={handle} symbol={symbol} interval={interval} accountId={accountId} onHover={onHover} onIndicators={onIndicators} fillsKey={fillsKey} />
        </Suspense>
      </div>
    </section>
  )
}
