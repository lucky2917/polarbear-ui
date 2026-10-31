import { TreemapChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'
import { formatMoneyCompact, formatPercent } from '../format.ts'
import { heat, LABEL_MIN, type HeatTile } from './markets.ts'
import styles from './Markets.module.css'

echarts.use([TreemapChart, TooltipComponent, LabelLayout, CanvasRenderer])

type Node = { name: string; value: [number, number] }

// ECharts has no size limit for treemap labels and label layout can only move a label, so the
// label of a tile under the minimum is moved off the canvas.
const OFF_CANVAS = -10_000

/** UI-SPEC 7.3 sector heatmap: area is traded value, colour is the day's change. */
export default function Heatmap({ tiles, label, onPick }: { tiles: HeatTile[]; label: string; onPick: (name: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chart = echarts.init(el)
    // Canvas cannot read CSS variables, so the theme's tokens are read and reapplied on change.
    const paint = () => {
      const token = (name: string) => getComputedStyle(el).getPropertyValue(name).trim()
      const palette = { down: token('--down'), mid: token('--surface-3'), up: token('--up'), text: token('--text'), bg: token('--bg') }
      chart.setOption({
        animation: false,
        tooltip: {
          backgroundColor: token('--surface-2'),
          borderColor: token('--line-strong'),
          textStyle: { color: token('--text'), fontFamily: token('--font-sans'), fontSize: 12 },
          formatter: ({ name, value }: Node) =>
            `${echarts.format.encodeHTML(name)}<br/>${formatPercent(value[1])}, traded ${formatMoneyCompact(value[0])}`,
        },
        series: [
          {
            type: 'treemap',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            itemStyle: { borderColor: token('--surface-1'), borderWidth: 1, gapWidth: 1 },
            label: {
              position: 'insideTopLeft',
              padding: [4, 6],
              overflow: 'truncate',
              formatter: ({ name, value }: Node) => `{name|${name}}\n{pct|${formatPercent(value[1])}}`,
              rich: {
                name: { fontFamily: token('--font-sans'), fontSize: 12, lineHeight: 16 },
                pct: { fontFamily: token('--font-mono'), fontSize: 12, lineHeight: 16 },
              },
            },
            labelLayout: ({ rect }: { rect: { width: number; height: number } }) =>
              rect.width < LABEL_MIN.width || rect.height < LABEL_MIN.height ? { x: OFF_CANVAS, y: OFF_CANVAS } : {},
            data: tiles.map((t) => {
              const { fill, ink } = heat(t.changePct, palette)
              return { name: t.name, value: [t.value, t.changePct], itemStyle: { color: fill }, label: { color: ink } }
            }),
          },
        ],
      })
    }
    paint()
    chart.on('click', (event) => onPick(event.name))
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
  }, [tiles, onPick])

  return <div ref={ref} className={styles.heatmap} role="img" aria-label={label} />
}
