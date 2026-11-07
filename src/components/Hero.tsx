// The landing's identity carried into the app (D-98): a page opens on a display headline over the trading day's glow
// and the faint survey contours, then the working area underneath. Every Classic page uses this frame:
//
//   <Hero
//     label="Live AI trading"
//     kicker={<Chip tone="warn">Paper trading</Chip>}
//     title="Live AI trading"
//     figure={<HeroFigure value={formatMoneyChange(pnl)} sign={Math.sign(pnl)} words="today, after charges" />}
//     lede="One plain sentence."
//   />
//
// Spend the page's boldness here, on its one number, and keep the working area below quiet. A panel elsewhere that
// borrows the glow composes `glow` (and `contour`) from Hero.module.css.

import type { ReactNode } from 'react'
import { arrow } from '../format.ts'
import styles from './Hero.module.css'

type Props = {
  label: string
  kicker?: ReactNode
  title: ReactNode
  /** The one number that matters, a `HeroFigure`, right under the headline. */
  figure?: ReactNode
  lede?: ReactNode
  /** Beside the headline on a wide screen, under it on a phone. */
  aside?: ReactNode
  children?: ReactNode
}

export function Hero({ label, kicker, title, figure, lede, aside, children }: Props) {
  return (
    <header aria-label={label} className={styles.hero}>
      <div className={styles.main}>
        {kicker && <div className={styles.kicker}>{kicker}</div>}
        <h1 className={styles.title}>{title}</h1>
        {figure}
        {lede && <p className={styles.lede}>{lede}</p>}
        {children}
      </div>
      {aside && <div className={styles.aside}>{aside}</div>}
    </header>
  )
}

type FigureProps = {
  /** Formatted by the page, from the engine's figures only. */
  value: ReactNode
  /** A result's sign: it colours the figure and sets its triangle. Leave it out for a count. */
  sign?: number
  /** What the number is, in plain words, beside it. */
  words?: ReactNode
}

/** The one number that matters, in the display face (UI-SPEC 5.2 hero number). */
export function HeroFigure({ value, sign, words }: FigureProps) {
  return (
    <p className={styles.headline}>
      <span className={styles.figure} data-sign={sign} data-move={sign === undefined ? undefined : ''}>
        {sign ? <><span className={styles.arrow}>{arrow(sign)}</span> </> : null}
        {value}
      </span>
      {words && <span className={styles.words}>{words}</span>}
    </p>
  )
}
