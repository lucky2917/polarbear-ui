// The models view's live readings: the engine's timings from `GET /v0/pipeline`, polled once a
// second, with the hot loop's input rate worked out from two readings.

import { useEffect, useState } from 'react'
import type { Pipeline } from '../data/contract.ts'
import { fetchPipeline } from '../data/trading.ts'

const POLL_MS = 1_000

export type Reading = { pipeline: Pipeline; inputsPerSec?: number; ordersPerSec?: number }

/** A counter's rate between two readings; none across an engine restart. */
export function rateBetween(before: Pipeline | undefined, after: Pipeline, count: (p: Pipeline) => number): number | undefined {
  if (!before || after.t <= before.t || count(after) < count(before)) return undefined
  return ((count(after) - count(before)) * 1000) / (after.t - before.t)
}

export function usePipeline(): { reading?: Reading; failed: boolean } {
  const [reading, setReading] = useState<Reading>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let last: Pipeline | undefined
    let alive = true
    const poll = () =>
      fetchPipeline()
        .then((p) => {
          if (!alive) return
          setReading({ pipeline: p, inputsPerSec: rateBetween(last, p, (x) => x.inputs), ordersPerSec: rateBetween(last, p, (x) => x.order.count) })
          setFailed(false)
          last = p
        })
        .catch(() => alive && setFailed(true))
    void poll()
    const timer = setInterval(poll, POLL_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])
  return { reading, failed }
}

/** A bucket bound in nanoseconds as `≤ 4.1 µs`; the engine's percentiles are upper bounds. */
export function formatBound(ns: number | undefined): string {
  if (ns === undefined) return '—'
  if (ns < 1_000) return `≤ ${ns} ns`
  if (ns < 1_000_000) return `≤ ${(ns / 1_000).toFixed(ns < 10_000 ? 1 : 0)} µs`
  return `≤ ${(ns / 1_000_000).toFixed(ns < 10_000_000 ? 1 : 0)} ms`
}

const rate = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function formatRate(perSec: number | undefined, unit: string): string {
  return perSec === undefined ? '—' : `${rate.format(perSec)} ${unit}/s`
}

/** How busy an edge looks: a log scale of its rate, 0 when nothing flows, 1 from 10,000/s. */
export function activity(perSec: number | undefined): number {
  if (!perSec || perSec <= 0) return 0
  return Math.min(1, Math.max(0.08, Math.log10(perSec + 1) / 4))
}
