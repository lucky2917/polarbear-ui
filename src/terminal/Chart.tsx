// The price chart (UI-SPEC 7.2, D-1): KLineChart styled from the colour tokens, history from
// `GET /v0/candles`, the forming bar from the `candles:` topic, indicators and drawings kept per
// symbol through `/v0/layouts`, and this account's fills as markers. Loaded lazily.

import { dispose, init, type Chart as KChart, type KLineData, type Period } from 'klinecharts'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { request } from '../data/api.ts'
import type { Bar, CandleHistory, Interval, Layout, Trade } from '../data/contract.ts'
import { candleKey, candles } from '../data/live.ts'
import { stream } from '../data/stream.ts'
import { fetchLayout, fetchTrades, saveLayout } from '../data/trading.ts'
import css from './Chart.module.css'
import { INDICATORS, type ChartHandle } from './chartTools.ts'

const PERIODS: Record<Interval, Period> = {
  '1m': { type: 'minute', span: 1 },
  '5m': { type: 'minute', span: 5 },
  '15m': { type: 'minute', span: 15 },
  '1h': { type: 'hour', span: 1 },
  '1d': { type: 'day', span: 1 },
  '1w': { type: 'week', span: 1 },
}

const CANDLE_PANE = 'candle_pane'

type Drawing = { name: string; points: { timestamp?: number; value?: number }[] }

type Props = {
  symbol: string
  interval: Interval
  accountId: string | undefined
  onHover: (bar: Bar | undefined) => void
  /** Told the indicators shown whenever they change. */
  onIndicators: (names: string[]) => void
  /** Changes when this account's fills on the symbol change, to redraw the markers. */
  fillsKey: string
  ref: Ref<ChartHandle>
}

const toKLine = (b: Bar): KLineData => ({ timestamp: b.t, open: b.o / 100, high: b.h / 100, low: b.l / 100, close: b.c / 100, volume: b.v })
const toPaise = (rupees: number) => Math.round(rupees * 100)

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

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
  return {
    grid: { horizontal: { color: line, style: 'dashed' as const }, vertical: { color: line, style: 'dashed' as const } },
    candle: {
      type: 'candle_solid' as const,
      bar: { upColor: up, downColor: down, noChangeColor: dim, upBorderColor: up, downBorderColor: down, noChangeBorderColor: dim, upWickColor: up, downWickColor: down, noChangeWickColor: dim },
      priceMark: {
        high: { color: muted, textFamily: font },
        low: { color: muted, textFamily: font },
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
  }
}

export default function Chart({ symbol, interval, accountId, onHover, onIndicators, fillsKey, ref }: Props) {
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
    chart.createIndicator('VOL')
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
        try {
          const history = await request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(symbol)}?interval=${interval}${to}`)
          if (live.alive) callback(history.bars.map(toKLine), { forward: history.bars.length > 0, backward: false })
        } catch {
          if (live.alive) callback([], false)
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
    return () => {
      live.alive = false
      live.stop?.()
    }
  }, [symbol, interval])

  // Indicators and drawings for this symbol, saved when they change.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const state = { alive: true, layout: { indicators: [], drawings: [] } as Layout }
    const save = () => void saveLayout(symbol, state.layout).catch(() => undefined)
    const drawingsNow = (): Drawing[] =>
      chart.getOverlays({ groupId: 'drawing' }).map((o) => ({ name: o.name, points: o.points.map((p) => ({ timestamp: p.timestamp, value: p.value })) }))
    const keepDrawings = () => {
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
        ;(saved.drawings as Drawing[]).forEach((d) => d && typeof d.name === 'string' && addDrawing(d.name, d.points))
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
