// The landing's identity carried into the app (D-98): a page opens on a display headline over the trading day's glow
// and the faint survey contours, then the working area underneath.

import type { ReactNode } from 'react'
import styles from './Hero.module.css'

type Props = {
  label: string
  kicker?: ReactNode
  title: ReactNode
  lede?: ReactNode
  /** Beside the headline on a wide screen, under it on a phone. */
  aside?: ReactNode
  children?: ReactNode
}

export function Hero({ label, kicker, title, lede, aside, children }: Props) {
  return (
    <header aria-label={label} className={styles.hero}>
      <div className={styles.main}>
        {kicker && <div className={styles.kicker}>{kicker}</div>}
        <h1 className={styles.title}>{title}</h1>
        {lede && <p className={styles.lede}>{lede}</p>}
        {children}
      </div>
      {aside && <div className={styles.aside}>{aside}</div>}
    </header>
  )
}
