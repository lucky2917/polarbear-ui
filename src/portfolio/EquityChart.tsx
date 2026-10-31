import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import type { Point } from '../data/contract.ts'
import { formatDate, formatMoney, formatTime } from '../format.ts'
import { rebase } from './curve.ts'
import styles from './Portfolio.module.css'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const TWO_DAYS_MS = 172_800_000

type Hovered = { seriesName: string; marker: string; value: [number, number] }

// ECharts would show times in the browser's zone; the spec wants IST (UI-SPEC 4).
function tooltip(params: Hovered[]): string {
  const t = params[0]?.value[0]
  if (t === undefined) return ''
  const lines = params.map((p) => `${p.marker}${p.seriesName} ${formatMoney(Math.round(p.value[1]))}`)
  return [`${formatDate(t)} ${formatTime(t).slice(0, 5)}`, ...lines].join('<br/>')
}

export default function EquityChart({ equity, nifty }: { equity: Point[]; nifty: Point[] }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el)
    const rebased = rebase(nifty, equity)
    const times = [...equity, ...rebased].map((p) => p.t)
    const intraday = Math.max(...times) - Math.min(...times) < TWO_DAYS_MS
    // Canvas cannot read CSS variables, so the theme's tokens are read and reapplied on change.
    const paint = () => {
      const token = (name: string) => getComputedStyle(el).getPropertyValue(name).trim()
      const axis = { color: token('--text-dim'), fontFamily: token('--font-mono'), fontSize: 11 }
      const line = (name: string, points: Point[], color: string, fill: boolean) => ({
        name,
        type: 'line',
        data: points.map((p) => [p.t, p.value]),
        showSymbol: points.length === 1,
        lineStyle: { color, width: 1.5 },
        itemStyle: { color },
        areaStyle: fill ? { color, opacity: 0.1, origin: 'start' } : undefined,
      })
      chart.setOption({
        animation: false,
        grid: { left: 12, right: 16, top: 16, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: {
          trigger: 'axis',
          formatter: tooltip,
          backgroundColor: token('--surface-2'),
          borderColor: token('--line-strong'),
          textStyle: { color: token('--text') },
        },
        xAxis: {
          type: 'time',
          axisLabel: { ...axis, formatter: (t: number) => (intraday ? formatTime(t).slice(0, 5) : formatDate(t).slice(0, 6)) },
          axisLine: { lineStyle: { color: token('--line-strong') } },
          axisTick: { show: false },
          splitLine: { show: false },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { ...axis, formatter: (v: number) => formatMoney(v) },
          splitLine: { lineStyle: { color: token('--line') } },
        },
        series: [line('Equity', equity, token('--text'), true), line('NIFTY 50', rebased, token('--text-dim'), false)],
      })
    }
    paint()
    const themes = new MutationObserver(paint)
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const system = window.matchMedia('(prefers-color-scheme: light)')
    system.addEventListener('change', paint)
    const size = new ResizeObserver(() => chart.resize())
    size.observe(el)
    return () => {
      themes.disconnect()
      system.removeEventListener('change', paint)
      size.disconnect()
      chart.dispose()
    }
  }, [equity, nifty])

  return <div ref={ref} className={styles.chart} role="img" aria-label="Account equity and NIFTY 50 rebased to the same start" />
}
