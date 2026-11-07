// The in-app pricing page (design section 10): the person's plan and balance, then the same table as the landing.

import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { billing, billingFailed, refreshBilling } from '../data/platform.ts'
import { useValue } from '../data/live.ts'
import { PlanTable } from '../billing/PlanTable.tsx'
import { RenewalHalted, usePurchase } from '../billing/usePurchase.tsx'
import { lastsLine } from '../billing/Wallet.tsx'
import { formatCredits } from '../format.ts'
import styles from './Pricing.module.css'

export function Pricing() {
  const wallet = useValue(billing)
  const failed = useValue(billingFailed)
  const current = wallet?.plans.find((p) => p.id === wallet.plan)
  const { busy, purchase } = usePurchase()
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Plans and credits</h1>
        <span className={styles.subtitle}>Credits pay for questions, strategy drafts, backtests and Trade checks.</span>
      </header>
      {wallet ? (
        <>
          <p className={styles.current}>
            You are on <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{current?.name ?? wallet.plan}</Chip> with {formatCredits(wallet.balance)}.
            {lastsLine(wallet.runsOutAt) && ` ${lastsLine(wallet.runsOutAt)}`}
          </p>
          <RenewalHalted wallet={wallet} />
          <PlanTable
            plans={wallet.plans}
            packs={wallet.packs}
            freeAction={null}
            paymentsOpen={wallet.paymentsOpen}
            current={wallet.plan}
            onBuy={(item) => void purchase(item)}
            busy={busy}
          />
        </>
      ) : (
        <div className={styles.panel}>
          {failed ? <ErrorState message="Could not load the plans." onRetry={() => void refreshBilling()} /> : <Skeleton rows={6} />}
        </div>
      )}
    </div>
  )
}
