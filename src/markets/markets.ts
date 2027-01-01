// The arithmetic behind the Markets page's heatmap (UI-SPEC 7.3).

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
