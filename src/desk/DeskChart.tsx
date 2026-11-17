// The call desk's chart: the contract's 3-minute bars with the call's lines across them, named the way the academy
// names them on its own chart: ENTRY, SL and each target. A target already touched is drawn solid.

import { dispose, init, registerIndicator, registerOverlay, type Chart as KChart, type KLineData, type OverlayFigure } from 'klinecharts'
import { useEffect, useRef } from 'react'
import type { DeskBar } from '../data/contract.ts'
import { spreadLabels } from '../terminal/chartTools.ts'
import styles from './Desk.module.css'

export type DeskLine = { label: string; price: number; kind: 'entry' | 'stop' | 'target'; hit?: boolean }

type LinesData = { lines: DeskLine[]; colours: Record<DeskLine['kind'], string>; text: string; surface: string; font: string }

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

registerOverlay<LinesData>({
  name: 'pbDeskLines',
  totalStep: 2,
  needDefaultPointFigure: false,
  needDefaultXAxisFigure: false,
  needDefaultYAxisFigure: false,
  createPointFigures: ({ coordinates, bounding, overlay }): OverlayFigure[] => {
    const { lines, colours, surface, font } = overlay.extendData
    // Close targets share a few pixels, so their names are spread apart while the lines stay on their prices.
    const labelAt = spreadLabels(coordinates.map((c) => c.y), 0)
    return lines.flatMap((line, i): OverlayFigure[] => {
      const y = coordinates[i]?.y
      if (y === undefined) return []
      const colour = colours[line.kind]
      const solid = line.kind !== 'target' || line.hit
      return [
        {
          type: 'line',
          attrs: { coordinates: [{ x: 0, y }, { x: bounding.width, y }] },
          styles: { style: solid ? 'solid' : 'dashed', color: colour, size: line.kind === 'target' ? 1 : 2, dashedValue: [4, 4] },
          ignoreEvent: true,
        },
        {
          type: 'text',
          attrs: { x: 8, y: labelAt[i], text: `${line.label}  ${line.price.toFixed(2)}`, baseline: 'bottom' },
          styles: { color: colour, size: 11, family: font, backgroundColor: surface, borderRadius: 3, paddingLeft: 4, paddingRight: 4, paddingTop: 1, paddingBottom: 1 },
          ignoreEvent: true,
        },
      ]
    })
  },
})

const CANDLE_PANE = 'candle_pane'
const CLEAR = 'rgba(0, 0, 0, 0)'
// Room above the highest line and below the lowest, as a share of the price.
const MARGIN = 0.03

// Two unseen lines at the lowest and highest of the call's lines, so the price axis always takes in the stop and the
// farthest target, which the bars alone would leave off the chart.
registerIndicator<{ hi?: number; lo?: number }>({
  name: 'PB_DESK_RANGE',
  shortName: '',
  series: 'price',
  calcParams: [0, 0],
  figures: [
    { key: 'hi', type: 'line', styles: () => ({ color: CLEAR }) },
    { key: 'lo', type: 'line', styles: () => ({ color: CLEAR }) },
  ],
  calc: (list, indicator) => list.map(() => ({ lo: Number(indicator.calcParams[0]), hi: Number(indicator.calcParams[1]) })),
})

function chartStyles() {
  const up = token('--up')
  const down = token('--down')
  const dim = token('--text-dim')
  const line = token('--line')
  const font = token('--font-num')
  const axis = { axisLine: { show: false, color: line }, tickLine: { show: false, color: line }, tickText: { color: dim, size: 11, family: font } }
  return {
    grid: { horizontal: { color: line, style: 'dashed' as const, dashedValue: [2, 4] }, vertical: { show: false } },
    candle: {
      bar: { upColor: up, downColor: down, noChangeColor: dim, upBorderColor: up, downBorderColor: down, noChangeBorderColor: dim, upWickColor: up, downWickColor: down, noChangeWickColor: dim },
      priceMark: { high: { color: dim }, low: { color: dim }, last: { upColor: up, downColor: down, noChangeColor: dim } },
      tooltip: { showRule: 'none' as const },
    },
    indicator: { tooltip: { showRule: 'none' as const }, lastValueMark: { show: false } },
    xAxis: axis,
    yAxis: axis,
  }
}

const toKLine = ([timestamp, open, high, low, close, volume]: DeskBar): KLineData => ({ timestamp, open, high, low, close, volume })

export function DeskChart({ symbol, bars, lines }: { symbol: string; bars: DeskBar[]; lines: DeskLine[] }) {
  const box = useRef<HTMLDivElement>(null)
  const chartRef = useRef<KChart | null>(null)
  const data = useRef<DeskBar[]>(bars)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const chart = init(el, { styles: chartStyles(), locale: 'en-US', timezone: 'Asia/Kolkata' })
    if (!chart) return
    chartRef.current = chart
    chart.setPeriod({ type: 'minute', span: 3 })
    chart.setBarSpace(8)
    chart.setDataLoader({
      getBars: ({ type, callback }) => (type === 'init' ? callback(data.current.map(toKLine), false) : callback([], false)),
    })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(el)
    return () => {
      resize.disconnect()
      dispose(el)
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    data.current = bars
    const chart = chartRef.current
    if (!chart) return
    chart.setSymbol({ ticker: symbol, pricePrecision: 2, volumePrecision: 0 })
    chart.resetData()
  }, [symbol, bars])

  const linesKey = JSON.stringify(lines)
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const drawn: DeskLine[] = JSON.parse(linesKey)
    if (drawn.length === 0) return
    const prices = drawn.map((l) => l.price)
    chart.createIndicator({ name: 'PB_DESK_RANGE', paneId: CANDLE_PANE, calcParams: [Math.min(...prices) * (1 - MARGIN), Math.max(...prices) * (1 + MARGIN)] }, true)
    const at = data.current.at(-1)?.[0] ?? Date.now()
    chart.createOverlay({
      name: 'pbDeskLines',
      groupId: 'desk',
      lock: true,
      points: drawn.map((l) => ({ timestamp: at, value: l.price })),
      extendData: {
        lines: drawn,
        colours: { entry: token('--aurora-a'), stop: token('--down'), target: token('--up') },
        text: token('--text'),
        surface: token('--surface-1'),
        font: token('--font-num'),
      } satisfies LinesData,
    })
    return () => {
      chart.removeOverlay({ groupId: 'desk' })
      chart.removeIndicator({ name: 'PB_DESK_RANGE' })
    }
  }, [linesKey, symbol, bars])

  return <div ref={box} className={styles.chart} role="img" aria-label={`${symbol} 3-minute chart with the call's entry, stop and targets`} />
}
