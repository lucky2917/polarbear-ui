// The locked-Pro pattern: a locked part says exactly what it holds and puts the Pro price on its button. What it
// holds comes from the engine's counts (contract section 9); the price from the plans the wallet already read, so a
// change to credits or locks in the engine reaches every lock through these two inputs. Use it in place of the
// locked part itself, never as a banner:
//
//   <ProLock what="20 more likely leaders today, with their chances" detail="Pro shows every pick on both lists." />
//   <ProLock what="Watch our agents trade live" holds={['Every order as it happens, with its reason', ...]} />
//
// No countdowns or scarcity; the counts are the engine's and the button goes to the plans.

import { Lock } from 'lucide-react'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatRupees } from '../format.ts'
import { LinkButton } from './Button.tsx'
import styles from './ProLock.module.css'

const PRICING = '/pricing'

/** `Pro · ₹899 a month`, or `See Pro` until the plans are read. */
export function useProPrice(): string {
  const pro = useValue(billing)?.plans.find((p) => p.id === 'pro_monthly')
  return pro && pro.interval ? `Pro · ${formatRupees(pro.pricePaise)} a ${pro.interval}` : 'See Pro'
}

type Props = {
  what: string
  detail?: string
  /** What Pro shows here, one plain line each, when one sentence cannot say it. */
  holds?: string[]
  className?: string
}

export function ProLock({ what, detail, holds, className }: Props) {
  const price = useProPrice()
  return (
    <div className={[styles.lock, className].filter(Boolean).join(' ')}>
      <Lock size={16} strokeWidth={1.75} aria-hidden="true" className={styles.icon} />
      <div className={styles.text}>
        <p className={styles.what}>{what}</p>
        {detail && <p className={styles.detail}>{detail}</p>}
        {holds && (
          <ul className={styles.holds}>
            {holds.map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
      </div>
      <LinkButton variant="secondary" size={32} href={PRICING} aria-label={`${price}: ${what}`}>{price}</LinkButton>
    </div>
  )
}
