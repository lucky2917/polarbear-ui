// The page head (D-98, D-132): the page's name and state, its one number, a few figures and its actions in one short
// band over the working area, with one quiet line under it. Every page uses this frame:
//
//   <Hero
//     label="AI Trader"
//     kicker={<Chip tone="warn">Paper trading</Chip>}
//     title="AI Trader"
//     figure={<HeroFigure value={formatMoneyChange(pnl)} sign={Math.sign(pnl)} words="today, after charges" />}
//     figures={<Figure label="Charges" note="already taken off">{formatMoney(charges)}</Figure>}
//     lede="One plain sentence."
//   />

import type { ReactNode } from 'react'
import { arrow } from '../format.ts'
import styles from './Hero.module.css'
import screen from './Screen.module.css'

type Props = {
  label: string
  /** The page's state beside its name, as chips. */
  kicker?: ReactNode
  title: ReactNode
  /** The one number that matters, a `HeroFigure`, right under the name. */
  figure?: ReactNode
  /** A few more, each a `Figure`. */
  figures?: ReactNode
  lede?: ReactNode
  /** The page's actions, at the far side. */
  aside?: ReactNode
  children?: ReactNode
}

export function Hero({ label, kicker, title, figure, figures, lede, aside, children }: Props) {
  return (
    <header aria-label={label} className={styles.hero}>
      <div className={`${screen.headline} ${styles.row}`}>
        <div className={screen.money}>
          <div className={styles.name}>
            <h1>{title}</h1>
            {kicker}
          </div>
          {figure}
        </div>
        {figures && <dl className={screen.figures}>{figures}</dl>}
        {aside && <div className={screen.controls}>{aside}</div>}
      </div>
      {lede && <p className={styles.lede}>{lede}</p>}
      {children}
    </header>
  )
}

export function Figure({ label, children, note, tone }: { label: string; children: ReactNode; note?: ReactNode; tone?: number }) {
  return (
    <div className={screen.figure}>
      <dt>{label}</dt>
      <dd><span data-sign={tone}>{children}</span></dd>
      {note !== undefined && <dd className={screen.note}>{note}</dd>}
    </div>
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
    <>
      <p className={screen.big} data-sign={sign} data-move={sign === undefined ? undefined : ''}>
        <span>{sign ? <><span className={styles.arrow}>{arrow(sign)}</span> </> : null}{value}</span>
      </p>
      {words && <p className={`${screen.when} ${styles.words}`}>{words}</p>}
    </>
  )
}
