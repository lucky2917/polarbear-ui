import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import type { SessionScore } from '../data/contract.ts'
import { formatBps, formatSession } from '../format.ts'
import styles from './Predictions.module.css'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

type Day = Pick<SessionScore, 'session' | 'netBps'>

function cumulative(sessions: Day[]): number[] {
  let total = 0
  return sessions.map((s) => (total += s.netBps))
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
      const axis = { color: token('--text-dim'), fontFamily: token('--font-mono'), fontSize: 11 }
      chart.setOption({
        animation: false,
        grid: { left: 48, right: 12, top: 12, bottom: 24 },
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
          axisLabel: { ...axis, formatter: (v: number) => `${v}` },
          splitLine: { lineStyle: { color: token('--line') } },
        },
        series: [
          {
            name: 'Cumulative net',
            type: 'line',
            data: cumulative(sessions),
            symbolSize: 6,
            lineStyle: { color: token('--aurora-a'), width: 2 },
            itemStyle: { color: token('--aurora-a') },
          },
        ],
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
