import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import type { AskChart } from '../data/contract.ts'
import { formatSession } from '../format.ts'
import styles from './Research.module.css'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

// Core's title carries the unit ("RELIANCE close, Rs"), so values show as plain numbers.
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

type Hovered = { name: string; value: number }

export default function AnswerChart({ chart }: { chart: AskChart }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const instance = echarts.init(el)
    const { points } = chart
    // Canvas cannot read CSS variables, so the theme's tokens are read and reapplied on change.
    const paint = () => {
      const token = (name: string) => getComputedStyle(el).getPropertyValue(name).trim()
      const axis = { color: token('--text-dim'), fontFamily: token('--font-mono'), fontSize: 11 }
      instance.setOption({
        animation: false,
        grid: { left: 12, right: 16, top: 12, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: {
          trigger: 'axis',
          formatter: ([p]: Hovered[]) => (p ? `${formatSession(p.name)}<br/>${number.format(p.value)}` : ''),
          backgroundColor: token('--surface-2'),
          borderColor: token('--line-strong'),
          textStyle: { color: token('--text') },
        },
        xAxis: {
          type: 'category',
          data: points.map((p) => p.day),
          axisLabel: { ...axis, alignMaxLabel: 'right', formatter: (day: string) => formatSession(day) },
          axisLine: { lineStyle: { color: token('--line-strong') } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { ...axis, formatter: (v: number) => number.format(v) },
          splitLine: { lineStyle: { color: token('--line') } },
        },
        series: [
          {
            name: chart.title,
            type: 'line',
            data: points.map((p) => p.value),
            showSymbol: points.length === 1,
            lineStyle: { color: token('--text'), width: 1.5 },
            itemStyle: { color: token('--text') },
            areaStyle: { color: token('--text'), opacity: 0.1, origin: 'start' },
          },
        ],
      })
    }
    paint()
    const themes = new MutationObserver(paint)
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const system = window.matchMedia('(prefers-color-scheme: light)')
    system.addEventListener('change', paint)
    const size = new ResizeObserver(() => instance.resize())
    size.observe(el)
    return () => {
      themes.disconnect()
      system.removeEventListener('change', paint)
      size.disconnect()
      instance.dispose()
    }
  }, [chart])

  return <div ref={ref} className={styles.chart} role="img" aria-label={chart.title} />
}
