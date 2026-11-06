// The locked-Pro pattern: a locked part says exactly what it holds and puts the Pro price on its button. What it
// holds comes from the engine's counts (contract section 9); the price from the plans the wallet already read, so a
// change to credits or locks in the engine reaches every lock through these two inputs.

import { Lock } from 'lucide-react'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatRupees } from '../format.ts'
import { LinkButton } from './Button.tsx'
import styles from './ProLock.module.css'

const PRICING = '/pricing'

/** `Pro · ₹699 a month`, or `See Pro` until the plans are read. */
export function useProPrice(): string {
  const pro = useValue(billing)?.plans.find((p) => p.id === 'pro_monthly')
  return pro && pro.interval ? `Pro · ${formatRupees(pro.pricePaise)} a ${pro.interval}` : 'See Pro'
}

type Props = { what: string; detail?: string; className?: string }

export function ProLock({ what, detail, className }: Props) {
  const price = useProPrice()
  return (
    <div className={[styles.lock, className].filter(Boolean).join(' ')}>
      <Lock size={16} strokeWidth={1.75} aria-hidden="true" className={styles.icon} />
      <div className={styles.text}>
        <p className={styles.what}>{what}</p>
        {detail && <p className={styles.detail}>{detail}</p>}
      </div>
      <LinkButton variant="secondary" size={32} href={PRICING} aria-label={`${price}: ${what}`}>{price}</LinkButton>
    </div>
  )
}
