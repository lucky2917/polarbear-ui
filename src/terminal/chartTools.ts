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

export type ChartHandle = {
  toggleIndicator: (name: string) => void
  draw: (name: string) => void
}
