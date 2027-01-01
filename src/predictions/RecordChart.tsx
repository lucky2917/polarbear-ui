import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import type { EdgeHistoryKind, SessionScore } from '../data/contract.ts'
import { formatBps, formatSession } from '../format.ts'
import { HISTORY_KINDS } from './describe.ts'
import styles from './Predictions.module.css'

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

type Day = Pick<SessionScore, 'session' | 'netBps'> & { kind?: EdgeHistoryKind }

/** A running total for each kind of day, so backtest and live days are never added together; each gaps where the other runs. */
function totals(sessions: Day[]): { kind?: EdgeHistoryKind; data: (number | null)[] }[] {
  return [...new Set(sessions.map((s) => s.kind))].map((kind) => {
    let total = 0
    return { kind, data: sessions.map((s) => (s.kind === kind ? (total += s.netBps) : null)) }
  })
}

export default function RecordChart({ sessions }: { sessions: Day[] }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el)
    // Canvas cannot read CSS variables, so the theme's tokens are read and reapplied on change.
    const paint = () => {
      const token = (name: string) => getComputedStyle(el).getPropertyValue(name).trim()
      const axis = { color: token('--text-dim'), fontFamily: token('--font-num'), fontSize: 11 }
      const lines = totals(sessions)
      chart.setOption({
        animation: false,
        grid: { left: 48, right: 12, top: lines.length > 1 ? 32 : 12, bottom: 24 },
        // Two kinds also differ by dash, so the legend never rests on colour alone (UI-SPEC 5.1).
        legend: { show: lines.length > 1, top: 0, left: 40, textStyle: { color: token('--text-muted') } },
        tooltip: {
          trigger: 'axis',
          valueFormatter: (v: unknown) => (typeof v === 'number' ? formatBps(v) : ''),
          backgroundColor: token('--surface-2'),
          borderColor: token('--line-strong'),
          textStyle: { color: token('--text') },
        },
        xAxis: {
          type: 'category',
          data: sessions.map((s) => formatSession(s.session).slice(0, 6)),
          axisLabel: axis,
          axisLine: { lineStyle: { color: token('--line-strong') } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          axisLabel: { ...axis, formatter: (v: number) => `${v / 100}%` },
          splitLine: { lineStyle: { color: token('--line') } },
        },
        series: lines.map(({ kind, data }) => {
          const color = token(kind === 'backtest' ? '--text-muted' : '--aurora-a')
          return {
            name: kind ? HISTORY_KINDS[kind].label : 'Cumulative net',
            type: 'line',
            data,
            symbolSize: 6,
            lineStyle: { color, width: 2, type: kind === 'backtest' ? 'dashed' : 'solid' },
            itemStyle: { color },
          }
        }),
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
  }, [sessions])

  return <div ref={ref} className={styles.chart} role="img" aria-label="Cumulative net per trade, by session" />
}
