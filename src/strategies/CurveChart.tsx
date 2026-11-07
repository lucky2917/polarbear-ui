import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import { reducedMotion } from '../components/motion.ts'
import type { StrategyReport } from '../data/contract.ts'
import { formatMoney, formatMoneyCompact, formatSession } from '../format.ts'
import styles from './Strategies.module.css'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

type Hovered = { name: string; value: number }

export default function CurveChart({ curve }: { curve: StrategyReport['equityCurve'] }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el)
    // The first point of each year carries the year's label and line, so the curve reads year by year.
    const newYear = (index: number) => index === 0 || curve[index].day.slice(0, 4) !== curve[index - 1].day.slice(0, 4)
    // The line draws once, left to right, when the report arrives; a theme change repaints without it.
    let drawn = reducedMotion()
    // Canvas cannot read CSS variables, so the theme's tokens are read and reapplied on change.
    const paint = () => {
      const token = (name: string) => getComputedStyle(el).getPropertyValue(name).trim()
      const axis = { color: token('--text-dim'), fontFamily: token('--font-num'), fontSize: 11 }
      chart.setOption({
        animation: !drawn,
        animationDuration: 1600,
        animationEasing: 'cubicOut',
        grid: { left: 12, right: 16, top: 16, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
        tooltip: {
          trigger: 'axis',
          formatter: ([p]: Hovered[]) => (p ? `${formatSession(p.name)}<br/>${formatMoney(p.value)}` : ''),
          backgroundColor: token('--surface-2'),
          borderColor: token('--line-strong'),
          textStyle: { color: token('--text') },
        },
        xAxis: {
          type: 'category',
          data: curve.map((p) => p.day),
          axisLabel: { ...axis, interval: newYear, hideOverlap: true, formatter: (day: string) => day.slice(0, 4) },
          axisLine: { lineStyle: { color: token('--line-strong') } },
          axisTick: { show: false },
          splitLine: { show: true, interval: newYear, lineStyle: { color: token('--line') } },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { ...axis, formatter: (v: number) => formatMoneyCompact(v) },
          splitLine: { lineStyle: { color: token('--line') } },
        },
        series: [
          {
            name: 'Equity',
            type: 'line',
            data: curve.map((p) => p.equity),
            showSymbol: curve.length === 1,
            lineStyle: { color: token('--text'), width: 1.5 },
            itemStyle: { color: token('--text') },
            areaStyle: { color: token('--text'), opacity: 0.1, origin: 'start' },
          },
        ],
      })
      drawn = true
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
  }, [curve])

  return <div ref={ref} className={styles.chart} role="img" aria-label="Equity through the test, after every charge" />
}
