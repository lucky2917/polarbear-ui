// The price chart (UI-SPEC 7.2, D-1): KLineChart styled from the colour tokens, history from
// `GET /v0/candles`, the forming bar from the `candles:` topic, indicators and drawings kept per
// symbol through `/v0/layouts`, and this account's fills as markers. Loaded lazily.

import { dispose, init, registerIndicator, registerOverlay, type Chart as KChart, type KLineData, type OverlayFigure, type Period } from 'klinecharts'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { request } from '../data/api.ts'
import type { Bar, CandleHistory, Interval, Layout, Trade } from '../data/contract.ts'
import { candleHistory } from '../data/candles.ts'
import { candleKey, candles } from '../data/live.ts'
import { stream } from '../data/stream.ts'
import { fetchLayout, fetchTrades, saveLayout } from '../data/trading.ts'
import { vwap } from './ai.ts'
import css from './Chart.module.css'
import { collapsed, INDICATORS, type ChartHandle, type ChartState, type Levels } from './chartTools.ts'

const PERIODS: Record<Interval, Period> = {
  '1m': { type: 'minute', span: 1 },
  '5m': { type: 'minute', span: 5 },
  '15m': { type: 'minute', span: 15 },
  '1h': { type: 'hour', span: 1 },
  '1d': { type: 'day', span: 1 },
  '1w': { type: 'week', span: 1 },
}

const CANDLE_PANE = 'candle_pane'
const INTRADAY = new Set<Interval>(['1m', '5m', '15m', '1h'])

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

// D-60: VWAP from the engine's own bars, drawn as KLineChart draws its indicators.
registerIndicator<{ vwap?: number }>({
  name: 'PB_VWAP',
  shortName: 'VWAP',
  series: 'price',
  precision: 2,
  figures: [{ key: 'vwap', title: 'VWAP: ', type: 'line' }],
  calc: (list) => vwap(list.map((k) => ({ t: k.timestamp, h: k.high, l: k.low, c: k.close, v: k.volume ?? 0 }))).map((v) => ({ vwap: v })),
})

type LevelData = { label: string; colour: string; band?: boolean }

const LEGEND_HEIGHT = 32

/** A dashed level across the pane with its name at the left: the previous session's high, low and close. */
registerOverlay<LevelData>({
  name: 'pbLevel',
  totalStep: 2,
  needDefaultPointFigure: false,
  needDefaultXAxisFigure: false,
  needDefaultYAxisFigure: false,
  createPointFigures: ({ coordinates, bounding, overlay }): OverlayFigure[] => {
    const y = coordinates[0]?.y
    if (y === undefined) return []
    const { label, colour } = overlay.extendData
    // The indicator legend owns the pane's top-left corner, so a level near the top labels itself below its line.
    const below = y < LEGEND_HEIGHT
    return [
      { type: 'line', attrs: { coordinates: [{ x: 0, y }, { x: bounding.width, y }] }, styles: { style: 'dashed', color: colour, dashedValue: [3, 4] }, ignoreEvent: true },
      { type: 'text', attrs: { x: 6, y: below ? y + 3 : y - 3, text: label, baseline: below ? 'top' : 'bottom' }, styles: { color: colour, size: 10, backgroundColor: 'transparent', paddingLeft: 0, paddingRight: 0 }, ignoreEvent: true },
    ]
  },
})

/** D-61: core's next-hour 80% range as a shaded zone across the pane, named for its horizon. */
registerOverlay<LevelData>({
  name: 'pbBand',
  totalStep: 3,
  needDefaultPointFigure: false,
  needDefaultXAxisFigure: false,
  needDefaultYAxisFigure: false,
  createPointFigures: ({ coordinates, bounding, overlay }): OverlayFigure[] => {
    const [a, b] = coordinates
    if (!a || !b) return []
    const top = Math.min(a.y, b.y)
    const { label, colour } = overlay.extendData
    return [
      { type: 'rect', attrs: { x: 0, y: top, width: bounding.width, height: Math.max(1, Math.abs(a.y - b.y)) }, styles: { style: 'fill', color: colour }, ignoreEvent: true },
      { type: 'text', attrs: { x: bounding.width - 8, y: top + 3, text: label, align: 'right', baseline: 'top' }, styles: { color: token('--aurora-a'), size: 10, backgroundColor: 'transparent', paddingLeft: 0, paddingRight: 0 }, ignoreEvent: true },
    ]
  },
})

type Drawing = { name: string; points: { timestamp?: number; value?: number }[] }

type Props = {
  symbol: string
  interval: Interval
  accountId: string | undefined
  onHover: (bar: Bar | undefined) => void
  /** Told the indicators shown whenever they change. */
  onIndicators: (names: string[]) => void
  /** Told whether history is loading, drawn, missing or unreadable, for `symbol|interval`. */
  onState: (state: ChartState, of: string) => void
  levels?: Levels
  /** Changes when this account's fills on the symbol change, to redraw the markers. */
  fillsKey: string
  ref: Ref<ChartHandle>
}

const toKLine = (b: Bar): KLineData => ({ timestamp: b.t, open: b.o / 100, high: b.h / 100, low: b.l / 100, close: b.c / 100, volume: b.v })
const toPaise = (rupees: number) => Math.round(rupees * 100)

function styles() {
  const up = token('--up')
  const down = token('--down')
  const line = token('--line')
  const dim = token('--text-dim')
  const muted = token('--text-muted')
  const text = token('--text')
  const surface = token('--surface-2')
  const font = token('--font-mono')
  const axis = { axisLine: { color: line }, tickLine: { color: line }, tickText: { color: dim, size: 11, family: font } }
  const crossText = { color: text, family: font, size: 11, borderColor: line, backgroundColor: surface }
  const lineStyle = (color: string) => ({ style: 'solid' as const, smooth: false, size: 1, color, dashedValue: [2, 2] })
  return {
    indicator: {
      bars: [{ upColor: token('--up-weak'), downColor: token('--down-weak'), noChangeColor: token('--surface-3') }],
      lines: [lineStyle(token('--aurora-b')), lineStyle(muted), lineStyle(token('--aurora-a')), lineStyle(dim), lineStyle(text)],
      tooltip: { title: { color: muted, family: font, size: 11 }, legend: { color: muted, family: font, size: 11 } },
    },
    grid: { horizontal: { color: line, style: 'dashed' as const }, vertical: { color: line, style: 'dashed' as const } },
    candle: {
      type: 'candle_solid' as const,
      bar: { upColor: up, downColor: down, noChangeColor: dim, upBorderColor: up, downBorderColor: down, noChangeBorderColor: dim, upWickColor: up, downWickColor: down, noChangeWickColor: dim },
      // The day-range bar and the previous session's levels carry the extremes; KLineChart's own tags are off.
      priceMark: {
        high: { show: false },
        low: { show: false },
        last: { upColor: up, downColor: down, noChangeColor: dim, line: { style: 'dashed' as const }, text: { family: font } },
      },
      tooltip: { showRule: 'none' as const },
    },
    xAxis: axis,
    yAxis: axis,
    separator: { color: line },
    crosshair: {
      horizontal: { line: { color: muted, style: 'dashed' as const }, text: crossText },
      vertical: { line: { color: muted, style: 'dashed' as const }, text: crossText },
    },
    // A person's drawings in the station's colours, not KLineChart's blue.
    overlay: {
      line: { color: token('--aurora-a') },
      point: { color: token('--aurora-a'), borderColor: token('--aurora-a-weak'), activeColor: token('--aurora-a'), activeBorderColor: token('--aurora-a-weak') },
      text: { color: muted, size: 10, backgroundColor: 'transparent', borderColor: 'transparent', paddingLeft: 0, paddingRight: 0 },
    },
  }
}

export default function Chart({ symbol, interval, accountId, onHover, onIndicators, onState, fillsKey, levels, ref }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chartRef = useRef<KChart | null>(null)
  const api = useRef<ChartHandle | null>(null)

  useImperativeHandle(ref, () => ({
    toggleIndicator: (name) => api.current?.toggleIndicator(name),
    draw: (name) => api.current?.draw(name),
  }), [])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const chart = init(el, { styles: styles(), locale: 'en-US', timezone: 'Asia/Kolkata' })
    if (!chart) return
    chartRef.current = chart
    // Volume bars only: the moving averages KLineChart adds would be colour without meaning (UI-SPEC 3).
    chart.createIndicator({ name: 'VOL', calcParams: [] })
    chart.subscribeAction('onCrosshairChange', (data) => {
      const k = (data as { kLineData?: KLineData }).kLineData
      onHover(k ? { t: k.timestamp, o: toPaise(k.open), h: toPaise(k.high), l: toPaise(k.low), c: toPaise(k.close), v: k.volume ?? 0 } : undefined)
    })
    const resize = new ResizeObserver(() => chart.resize())
    resize.observe(el)
    // The theme can change while the chart is open.
    const restyle = () => chart.setStyles(styles())
    const themeWatch = new MutationObserver(restyle)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const media = matchMedia('(prefers-color-scheme: light)')
    media.addEventListener('change', restyle)
    return () => {
      resize.disconnect()
      themeWatch.disconnect()
      media.removeEventListener('change', restyle)
      dispose(el)
      chartRef.current = null
    }
  }, [onHover])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const live = { alive: true, stop: undefined as (() => void) | undefined }
    chart.setSymbol({ ticker: symbol, pricePrecision: 2, volumePrecision: 0 })
    chart.setPeriod(PERIODS[interval])
    chart.setDataLoader({
      getBars: async ({ type, timestamp, callback }) => {
        if (type === 'backward' || type === 'update') return callback([], false)
        const to = type === 'forward' && timestamp ? `&to=${timestamp - 1}` : ''
        const of = `${symbol}|${interval}`
        try {
          // The first page comes from the shared history, so a symbol already seen draws at once.
          const history = to ? await request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(symbol)}?interval=${interval}${to}`) : await candleHistory(symbol, interval)
          if (!live.alive) return
          callback(history.bars.map(toKLine), { forward: history.bars.length > 0, backward: false })
          if (!to) onState(history.bars.length > 0 ? 'ready' : 'empty', of)
        } catch {
          if (!live.alive) return
          callback([], false)
          if (!to) onState('error', of)
        }
      },
      subscribeBar: ({ callback }) => {
        const key = candleKey(symbol, interval)
        const unsubscribeTopic = stream.subscribe([`candles:${symbol}:${interval}`])
        const off = candles.subscribe(key, () => {
          const c = candles.get(key)
          if (c) callback(toKLine(c))
        })
        live.stop = () => {
          off()
          unsubscribeTopic()
        }
      },
      unsubscribeBar: () => live.stop?.(),
    })
    // VWAP belongs to the session, so it shows on intraday intervals only.
    if (INTRADAY.has(interval)) chart.createIndicator({ name: 'PB_VWAP', paneId: CANDLE_PANE }, true)
    return () => {
      live.alive = false
      live.stop?.()
      chart.removeIndicator({ name: 'PB_VWAP' })
    }
  }, [symbol, interval, onState])

  // The previous session's high, low and close, and core's next-hour range, redrawn when they change.
  const levelsKey = JSON.stringify(levels ?? {})
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const drawn: Levels = JSON.parse(levelsKey)
    const at = Date.now()
    const muted = token('--text-muted')
    const level = (value: number, label: string) =>
      chart.createOverlay({ name: 'pbLevel', groupId: 'levels', lock: true, points: [{ timestamp: at, value: value / 100 }], extendData: { label, colour: muted } })
    if (drawn.previous) {
      level(drawn.previous.high, 'Previous high')
      level(drawn.previous.low, 'Previous low')
      level(drawn.previous.close, 'Previous close')
    }
    if (drawn.band) {
      chart.createOverlay({
        name: 'pbBand',
        groupId: 'levels',
        lock: true,
        points: [{ timestamp: at, value: drawn.band.high / 100 }, { timestamp: at, value: drawn.band.low / 100 }],
        extendData: { label: 'Next hour, 80% range', colour: token('--aurora-a-weak') },
      })
    }
    return () => {
      chart.removeOverlay({ groupId: 'levels' })
    }
  }, [levelsKey, symbol, interval])

  // Indicators and drawings for this symbol, saved when they change.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const state = { alive: true, layout: { indicators: [], drawings: [] } as Layout }
    const save = () => void saveLayout(symbol, state.layout).catch(() => undefined)
    const drawingsNow = (): Drawing[] =>
      chart.getOverlays({ groupId: 'drawing' }).map((o) => ({ name: o.name, points: o.points.map((p) => ({ timestamp: p.timestamp, value: p.value })) }))
    const keepDrawings = () => {
      for (const o of chart.getOverlays({ groupId: 'drawing' })) if (collapsed(o.name, o)) chart.removeOverlay({ id: o.id })
      state.layout = { ...state.layout, drawings: drawingsNow() }
      save()
    }
    const addDrawing = (name: string, points?: Drawing['points']) =>
      chart.createOverlay({
        name,
        groupId: 'drawing',
        points,
        onDrawEnd: () => {
          keepDrawings()
          return false
        },
        onPressedMoveEnd: () => {
          keepDrawings()
          return false
        },
        onRightClick: (event) => {
          chart.removeOverlay({ id: event.overlay.id })
          keepDrawings()
          return true
        },
      })
    const show = (name: string, on: boolean) => {
      const spec = INDICATORS.find((i) => i.name === name)
      if (!spec) return
      if (!on) chart.removeIndicator({ name })
      else if (spec.overlay) chart.createIndicator({ name, calcParams: [...spec.params], paneId: CANDLE_PANE }, true)
      else chart.createIndicator({ name, calcParams: [...spec.params] })
    }
    const announce = () => onIndicators(state.layout.indicators.map((i) => i.name))
    api.current = {
      toggleIndicator: (name) => {
        const spec = INDICATORS.find((i) => i.name === name)
        if (!spec) return
        const on = !state.layout.indicators.some((i) => i.name === name)
        show(name, on)
        state.layout = {
          ...state.layout,
          indicators: on ? [...state.layout.indicators, { name, params: [...spec.params] }] : state.layout.indicators.filter((i) => i.name !== name),
        }
        announce()
        save()
      },
      draw: (name) => addDrawing(name),
    }
    fetchLayout(symbol)
      .then((saved) => {
        if (!state.alive) return
        state.layout = saved
        saved.indicators.forEach((i) => show(i.name, true))
        const drawings = (saved.drawings as Drawing[]).filter((d) => d && typeof d.name === 'string' && Array.isArray(d.points))
        drawings.filter((d) => !collapsed(d.name, d)).forEach((d) => addDrawing(d.name, d.points))
        // A collapsed drawing saved before is dropped from the layout too, so it never comes back.
        if (drawings.some((d) => collapsed(d.name, d))) keepDrawings()
        announce()
      })
      .catch(() => undefined)
    return () => {
      state.alive = false
      state.layout.indicators.forEach((i) => show(i.name, false))
      chart.removeOverlay({ groupId: 'drawing' })
      api.current = null
    }
  }, [symbol, onIndicators])

  // UI-SPEC 7.2 trade markers: this account's fills on this symbol.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !accountId) return
    let alive = true
    fetchTrades({ account: accountId, symbol })
      .then((page) => {
        if (!alive) return
        chart.removeOverlay({ groupId: 'fills' })
        page.items.forEach((t: Trade) =>
          chart.createOverlay({
            name: 'simpleAnnotation',
            groupId: 'fills',
            lock: true,
            points: [{ timestamp: t.t, value: t.price / 100 }],
            extendData: `${t.side === 'buy' ? 'B' : 'S'} ${t.qty} @ ${(t.price / 100).toFixed(2)} · ${t.orderId}`,
            styles: { text: { backgroundColor: token(t.side === 'buy' ? '--up' : '--down'), color: token('--bg') } },
          }),
        )
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [symbol, accountId, interval, fillsKey])

  return <div ref={box} className={css.chart} aria-label={`${symbol} price chart`} role="img" />
}
