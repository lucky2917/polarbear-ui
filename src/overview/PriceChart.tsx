// The overview's chart: the candles of one stock with where the account got in and where the price is now. A drawing
// rather than the terminal's chart, which carries tools and a heavier start this page does not need.

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { candleHistory } from '../data/candles.ts'
import type { Bar, Interval } from '../data/contract.ts'
import { istDayStart, useQuote, useQuotesOf, useValue } from '../data/live.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatDate, formatPercent, formatPrice, formatTime } from '../format.ts'
import { priceTicks, shownBars, timeTicks, withLast } from './chart.ts'
import { prefs } from './prefs.ts'
import styles from './PriceChart.module.css'

const VIEWS = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1h' },
  { value: '1d', label: 'Day' },
] as const
type View = (typeof VIEWS)[number]['value']

const REFRESH_MS = 60_000
const HEIGHT = 212
const AXIS_X = 72
const AXIS_Y = 28
const TOP = 12

type Props = { symbol: string; entry?: { price: number; side: 'Bought' | 'Sold short' } }

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const seen = new ResizeObserver(([box]) => setWidth(Math.floor(box.contentRect.width)))
    seen.observe(ref.current!)
    return () => seen.disconnect()
  }, [])
  return { ref, width }
}

function Drawing({ bars, view, width, entry }: { bars: Bar[]; view: View; width: number; entry?: Props['entry'] }) {
  const [at, setAt] = useState<number>()
  const { chart } = useValue(prefs)
  const plot = width - AXIS_X
  const step = plot / bars.length
  const low = Math.min(...bars.map((b) => b.l), entry?.price ?? Infinity)
  const high = Math.max(...bars.map((b) => b.h), entry?.price ?? -Infinity)
  const pad = (high - low || high * 0.01) * 0.08
  const bottom = HEIGHT - AXIS_Y
  const y = (p: number) => TOP + ((high + pad - p) / (high - low + pad * 2)) * (bottom - TOP)
  const x = (i: number) => (i + 0.5) * step
  const body = Math.max(1, Math.min(step * 0.62, 12))
  const last = bars.at(-1)!
  const closes = bars.map((b, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(b.c).toFixed(1)}`).join('')
  const hovered = at === undefined ? undefined : bars[at]
  const clear = (p: number) => Math.abs(y(p) - y(last.c)) > 20
  const entryY = entry && y(entry.price)
  const entryText = entry ? `${entry.side} at ${formatPrice(entry.price)}` : ''

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const i = Math.floor((event.clientX - event.currentTarget.getBoundingClientRect().left) / step)
    setAt(i >= 0 && i < bars.length ? i : undefined)
  }

  return (
    <>
      <p className={styles.reading} aria-hidden="true">
        {hovered ? (
          <>
            <span>{view === '1d' ? formatDate(hovered.t) : `${formatDate(hovered.t)} ${formatTime(hovered.t).slice(0, 5)}`}</span>
            <span>Open {formatPrice(hovered.o)}</span><span>High {formatPrice(hovered.h)}</span><span>Low {formatPrice(hovered.l)}</span><span>Close {formatPrice(hovered.c)}</span>
          </>
        ) : null}
      </p>
      <svg className={styles.chart} width={width} height={HEIGHT} role="img" aria-label={`Price from ${formatPrice(bars[0].o)} to ${formatPrice(last.c)}`} onPointerMove={onMove} onPointerLeave={() => setAt(undefined)}>
        {priceTicks(low, high).map((p) => (
          <g key={p}>
            <line className={styles.grid} x1={0} x2={plot} y1={y(p)} y2={y(p)} />
            {clear(p) && <text className={styles.tick} x={width} y={y(p) + 4} textAnchor="end">{formatPrice(p)}</text>}
          </g>
        ))}
        {timeTicks(bars, view, plot).map(({ i, label }) => <text key={i} className={styles.tick} x={x(i)} y={HEIGHT - 6} textAnchor="middle">{label}</text>)}
        {chart === 'line' ? (
          <>
            <path className={styles.area} d={`${closes}L${x(bars.length - 1)} ${bottom}L${x(0)} ${bottom}Z`} />
            <path className={styles.line} d={closes} />
          </>
        ) : (
          <g className={styles.candles}>
            {bars.map((b, i) => (
              <g key={b.t} className={b.c >= b.o ? styles.up : styles.down}>
                <line x1={x(i)} x2={x(i)} y1={y(b.h)} y2={y(b.l)} />
                <rect x={x(i) - body / 2} width={body} y={y(Math.max(b.o, b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} />
              </g>
            ))}
          </g>
        )}
        {entry && entryY !== undefined && (
          <g key={entry.price} className={styles.entry}>
            <line pathLength={1} x1={0} x2={plot} y1={entryY} y2={entryY} />
            <g transform={`translate(8 ${entryY + (entryY > bottom - 40 ? -32 : 8)})`}>
              <rect width={entryText.length * 6.5 + 18} height={24} rx={6} />
              <text x={10} y={16.5}>{entryText}</text>
            </g>
          </g>
        )}
        {hovered && at !== undefined && <line className={styles.cross} x1={x(at)} x2={x(at)} y1={TOP} y2={bottom} />}
        <g className={styles.last} transform={`translate(${plot + 6} ${y(last.c)})`}>
          <line x1={-6} x2={0} />
          <rect y={-12} width={AXIS_X - 6} height={24} rx={6} />
          <text x={(AXIS_X - 6) / 2} y={4.5} textAnchor="middle">{formatPrice(last.c)}</text>
        </g>
      </svg>
    </>
  )
}

export function PriceChart({ symbol, entry }: Props) {
  const [view, setView] = useState<View>('5m')
  const { ref, width } = useWidth()
  const quote = useQuote(symbol)
  useQuotesOf([symbol])
  const history = useRequest(`overview-chart|${symbol}|${view}`, () => candleHistory(symbol, view as Interval), REFRESH_MS)
  const all = shownBars(history.data?.bars ?? [], view, istDayStart)
  const bars = withLast(all, quote?.ltp)
  const last = bars.at(-1)
  const from = entry?.price ?? (quote?.prevClose || undefined)
  const move = last && from ? ((last.c - from) / from) * 100 : undefined
  return (
    <section className={styles.panel} aria-label={`${symbol} chart`}>
      <header className={styles.head}>
        <h2 className={styles.symbol}>{symbol}</h2>
        {last && <span className={styles.price}>{formatPrice(last.c)}</span>}
        {move !== undefined && <span className={styles.move} data-sign={Math.sign(move) * (entry?.side === 'Sold short' ? -1 : 1)}>{formatPercent(move)} {entry ? 'since entry' : 'since the last close'}</span>}
        <span className={styles.views}><Segmented label="Candle size" options={VIEWS} value={view} onChange={setView} /></span>
      </header>
      <div ref={ref} className={styles.plot}>
        {bars.length > 0 && width > AXIS_X * 2 ? (
          <Drawing bars={bars} view={view} width={width} entry={entry} />
        ) : history.failed ? (
          <p className={styles.empty}>The chart for {symbol} could not be loaded.</p>
        ) : history.data ? (
          <p className={styles.empty}>No prices for {symbol} yet.</p>
        ) : (
          <Skeleton rows={6} />
        )}
      </div>
    </section>
  )
}
