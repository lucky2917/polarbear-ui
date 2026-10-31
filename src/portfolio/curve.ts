import type { Point } from '../data/contract.ts'

/** UI-SPEC 7.6: NIFTY 50 scaled so its first close equals the account's first equity value. */
export function rebase(nifty: Point[], equity: Point[]): Point[] {
  const base = nifty[0]?.value
  const start = equity[0]?.value
  if (!base || start === undefined) return []
  return nifty.map((p) => ({ t: p.t, value: (p.value * start) / base }))
}

/** SVG polyline points for a series in a width x height box, inset 1 px so the stroke shows. */
export function sparkPoints(values: number[], width: number, height: number): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const inner = height - 2
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width
      const y = span === 0 ? height / 2 : 1 + inner - ((v - min) / span) * inner
      return `${+x.toFixed(1)},${+y.toFixed(1)}`
    })
    .join(' ')
}
