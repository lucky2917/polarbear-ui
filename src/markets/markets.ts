// The Markets page's intraday read and the arithmetic behind its heatmap and index lines
// (UI-SPEC 7.3).

import { request } from '../data/api.ts'
import type { Bar, CandleHistory } from '../data/contract.ts'
import { istDayStart } from '../data/live.ts'

/** UI-SPEC 7.3: the colour scale stops at plus or minus 4%. */
const HEAT_CLAMP_PCT = 4

/** UI-SPEC 7.3: smaller tiles carry no label. */
export const LABEL_MIN = { width: 48, height: 28 }

export type HeatTile = { name: string; value: number; changePct: number }

/** Colour tokens as `#RRGGBB`, the way tokens.css writes them. */
type HeatPalette = { down: string; mid: string; up: string; text: string; bg: string }

type Rgb = [number, number, number]

const parseHex = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * A tile's fill on the diverging scale `down .. mid .. up`, and whichever of the two text tokens
 * reads better on it: a full green or red tile needs dark text in both themes.
 */
export function heat(changePct: number, palette: HeatPalette): { fill: string; ink: string } {
  const t = Number.isFinite(changePct) ? Math.max(-1, Math.min(1, changePct / HEAT_CLAMP_PCT)) : 0
  const mid = parseHex(palette.mid)
  const end = parseHex(t < 0 ? palette.down : palette.up)
  const fill = mid.map((c, i) => Math.round(c + (end[i] - c) * Math.abs(t))) as Rgb
  const ink = contrast(fill, parseHex(palette.text)) >= contrast(fill, parseHex(palette.bg)) ? palette.text : palette.bg
  return { fill: `rgb(${fill.join(', ')})`, ink }
}

/** The bars of the latest session in a history: today's while the market trades, else the last day's. */
export function lastSession(bars: Bar[]): Bar[] {
  const last = bars.at(-1)
  if (!last) return []
  const start = istDayStart(last.t)
  return bars.filter((b) => b.t >= start)
}

const round = (n: number) => Math.round(n * 100) / 100

/** SVG polyline points for these values in a `width` by `height` box, the lowest at the bottom. */
export function linePoints(values: number[], width: number, height: number): string {
  if (values.length === 0) return ''
  const series = values.length === 1 ? [values[0], values[0]] : values
  const low = Math.min(...series)
  const span = Math.max(...series) - low
  const step = width / (series.length - 1)
  return series.map((v, i) => `${round(i * step)},${round(span > 0 ? height - ((v - low) / span) * height : height / 2)}`).join(' ')
}

// Enough to reach the last session across a long weekend without pulling weeks of bars.
const LINE_LOOKBACK_MS = 7 * 86_400_000

/** Each symbol's 5-minute bars for its latest session. */
export async function fetchIntraday(symbols: readonly string[]): Promise<Record<string, Bar[]>> {
  const from = Date.now() - LINE_LOOKBACK_MS
  const histories = await Promise.all(
    symbols.map((s) => request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(s)}?interval=5m&from=${from}`)),
  )
  return Object.fromEntries(symbols.map((s, i) => [s, lastSession(histories[i].bars)]))
}
