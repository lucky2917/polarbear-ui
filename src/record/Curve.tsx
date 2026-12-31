// The record's growth curve over its fall from the highest point, one drawing on one time axis.

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { formatPercent, formatSession } from '../format.ts'
import type { Point } from './stats.ts'
import styles from './Curve.module.css'

const HEIGHT = 300
const FALL = 76
const GAP = 26
const AXIS = 60
const TICKS = 4

function scale(low: number, high: number): number[] {
  const raw = (high - low) / TICKS || 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!
  const ticks: number[] = []
  for (let t = Math.ceil(low / step) * step; t <= high + 1e-9; t += step) ticks.push(t)
  return ticks
}

const short = (n: number) => `${n > 0 ? '+' : ''}${Math.abs(n) < 10 && n % 1 !== 0 ? n.toFixed(1) : Math.round(n)}%`

export function Curve({ points, label }: { points: Point[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [at, setAt] = useState<number>()
  useEffect(() => {
    const seen = new ResizeObserver(([box]) => setWidth(Math.floor(box.contentRect.width)))
    seen.observe(ref.current!)
    return () => seen.disconnect()
  }, [])

  const plot = Math.max(1, width - AXIS)
  // The curve starts at zero, before its first day.
  const totals = [0, ...points.map((p) => p.total)]
  const low = Math.min(...totals)
  const high = Math.max(...totals)
  const deepest = Math.min(-0.01, ...points.map((p) => p.drop))
  const x = (i: number) => (i / Math.max(1, points.length)) * plot
  const y = (v: number) => 10 + ((high - v) / (high - low || 1)) * (HEIGHT - 20)
  const fallTop = HEIGHT + GAP
  const fy = (v: number) => fallTop + (v / deepest) * FALL
  const line = totals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const fall = `M0 ${fallTop}${points.map((p, i) => `L${x(i + 1).toFixed(1)} ${fy(p.drop).toFixed(1)}`).join('')}L${plot} ${fallTop}Z`
  const shown = at === undefined ? points.at(-1) : points[at]
  const every = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plot / 110))))

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const i = Math.round(((event.clientX - event.currentTarget.getBoundingClientRect().left) / plot) * points.length) - 1
    setAt(Math.max(0, Math.min(points.length - 1, i)))
  }

  return (
    <div ref={ref} className={styles.curve}>
      <p className={styles.reading} aria-live="off">
        {shown && <><span>{formatSession(shown.session)}</span><span>Total <strong data-sign={Math.sign(shown.total)}>{formatPercent(shown.total)}</strong></span><span>Below the highest point <strong>{formatPercent(shown.drop)}</strong></span></>}
      </p>
      {width > AXIS && (
        <svg width={width} height={HEIGHT + GAP + FALL + 24} role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setAt(undefined)}>
          {scale(low, high).map((t) => (
            <g key={t}>
              <line className={t === 0 ? styles.zero : styles.grid} x1={0} x2={plot} y1={y(t)} y2={y(t)} />
              <text className={styles.tick} x={width} y={y(t) + 4} textAnchor="end">{short(t)}</text>
            </g>
          ))}
          <path className={styles.area} d={`${line}L${plot} ${y(low)}L0 ${y(low)}Z`} />
          <path className={styles.line} d={line} pathLength={1} />
          <line className={styles.zero} x1={0} x2={plot} y1={fallTop} y2={fallTop} />
          <path className={styles.fall} d={fall} />
          <text className={styles.tick} x={width} y={fallTop + 4} textAnchor="end">0%</text>
          <text className={styles.tick} x={width} y={fallTop + FALL + 4} textAnchor="end">{short(deepest)}</text>
          <text className={styles.tick} x={0} y={fallTop - 8}>Drawdown</text>
          {points.map((p, i) => (i % every === Math.floor(every / 2) ? <text key={p.session} className={styles.tick} x={x(i + 1)} y={HEIGHT + GAP + FALL + 20} textAnchor="middle">{points.length > 130 ? formatSession(p.session).slice(3) : formatSession(p.session).slice(0, 6)}</text> : null))}
          {at !== undefined && points[at] && (
            <g className={styles.cross}>
              <line x1={x(at + 1)} x2={x(at + 1)} y1={0} y2={fallTop + FALL} />
              <circle cx={x(at + 1)} cy={y(points[at].total)} r={4} />
            </g>
          )}
        </svg>
      )}
    </div>
  )
}
