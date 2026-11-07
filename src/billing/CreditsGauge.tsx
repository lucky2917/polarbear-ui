// The credits as a month (redesign plan, section 4): how far into this month they last at the person's pace, from the
// engine's `runsOutAt`. It shows no service's cost (D-106).

import type { CSSProperties } from 'react'
import type { Billing } from '../data/contract.ts'
import { useIstDay } from '../data/live.ts'
import { formatDate } from '../format.ts'
import { monthGauge } from './gauge.ts'
import { lastsLine } from './Wallet.tsx'
import styles from './CreditsGauge.module.css'

const NO_USE = 'You used no credits in the last 7 days.'

function monthEnd(wallet: Billing, endT: number): string {
  if (wallet.plan === 'free') return formatDate(endT)
  return `${wallet.cancelAtPeriodEnd ? 'Pro ends' : 'Pro renews'} ${formatDate(endT)}`
}

export function CreditsGauge({ wallet }: { wallet: Billing }) {
  const { endT, days, share } = monthGauge(wallet, useIstDay())
  return (
    <figure className={styles.gauge} aria-label="Your credits this month">
      <div className={styles.track} aria-hidden="true" style={{ '--share': share, '--days': days } as CSSProperties}>
        <span className={styles.fill} />
      </div>
      <div className={styles.scale} aria-hidden="true">
        <span>Today</span>
        <span>{monthEnd(wallet, endT)}</span>
      </div>
      <figcaption className={styles.line}>{lastsLine(wallet.runsOutAt) ?? NO_USE}</figcaption>
    </figure>
  )
}
