// The chart's indicator and drawing menus, apart from Chart.tsx so the menus do not pull the
// lazily loaded chart library into the main bundle.

export const INDICATORS = [
  { name: 'EMA', label: 'EMA 20, 50', params: [20, 50], overlay: true },
  { name: 'BOLL', label: 'Bollinger Bands', params: [20, 2], overlay: true },
  { name: 'RSI', label: 'RSI', params: [14], overlay: false },
  { name: 'MACD', label: 'MACD', params: [12, 26, 9], overlay: false },
] as const

export const DRAWINGS = [
  { name: 'segment', label: 'Trend line' },
  { name: 'horizontalStraightLine', label: 'Horizontal line' },
  { name: 'rayLine', label: 'Ray' },
  { name: 'parallelStraightLine', label: 'Parallel channel' },
  { name: 'fibonacciLine', label: 'Fibonacci retracement' },
] as const

type DrawingPoints = { points: { value?: number }[] }

/**
 * A Fibonacci retracement whose two points share a price draws all seven levels on one line, their labels piled
 * into one unreadable tag; it is dropped rather than drawn or kept.
 */
export function collapsed(name: string, drawing: DrawingPoints): boolean {
  const [a, b] = drawing.points
  return name === 'fibonacciLine' && a?.value !== undefined && a.value === b?.value
}

export type ChartHandle = {
  toggleIndicator: (name: string) => void
  draw: (name: string) => void
}

/** The chart's data: loading, drawn, no history, or history that could not be read (UI-SPEC 7.2a). */
export type ChartState = 'loading' | 'ready' | 'empty' | 'error'

/** Levels drawn on the candle pane: the previous session and core's next-hour range (D-61). */
export type Levels = { previous?: { high: number; low: number; close: number }; band?: { low: number; high: number } }
