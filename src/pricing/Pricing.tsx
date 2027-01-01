// The in-app pricing page (design section 10): the paid plan's price and the person's own plan in the head,
// the same table as the landing, then their credits as a month beside the policies. Every price and credit is the engine's, and no
// service's cost in credits is shown (D-106).

import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import { billing, billingFailed, refreshBilling } from '../data/platform.ts'
import { useValue } from '../data/live.ts'
import { CreditsGauge } from '../billing/CreditsGauge.tsx'
import type { Billing } from '../data/contract.ts'
import { PlanTable } from '../billing/PlanTable.tsx'
import { RenewalHalted, usePurchase } from '../billing/usePurchase.tsx'
import { planLine } from '../billing/Wallet.tsx'
import { PolicyLinks } from '../legal/SiteFooter.tsx'
import { formatCredits, formatQty, formatRupees } from '../format.ts'
import styles from './Pricing.module.css'

/** What the plan does next, without its name, which stands over it. */
function planNote(wallet: Billing): string {
  const [, next] = planLine(wallet).split(', ')
  return next ?? 'for as long as you like'
}

export function Pricing() {
  const wallet = useValue(billing)
  const failed = useValue(billingFailed)
  const current = wallet?.plans.find((p) => p.id === wallet.plan)
  const pro = wallet?.plans.find((p) => p.id === 'pro_monthly')
  const free = wallet?.plans.find((p) => p.id === 'free')
  const { busy, purchase } = usePurchase()
  return (
    <div className={screen.screen}>
      <Hero
        label="Pricing"
        kicker={current && <Chip tone={wallet?.plan === 'free' ? 'muted' : 'aurora'}>{current.name}</Chip>}
        title="Pricing"
        figure={pro && <HeroFigure value={formatRupees(pro.pricePaise)} words={`a month for Pro, with ${formatQty(pro.monthlyCredits)} credits each paid month and every Pro feature.`} />}
        figures={
          wallet && (
            <>
              <Figure label="Your plan" note={planNote(wallet)}>{current?.name ?? wallet.plan}</Figure>
              <Figure label="Your credits" note="left now">{formatQty(wallet.balance)}</Figure>
            </>
          )
        }
        lede={
          free?.signupCredits
            ? `Free starts you with ${formatCredits(free.signupCredits)}, once. Credit packs top up any plan, and their credits never expire.`
            : 'Credit packs top up any plan, and their credits never expire.'
        }
      />
      <div className={styles.work}>
        {wallet ? (
          <>
            <PlanTable
              plans={wallet.plans}
              packs={wallet.packs}
              freeAction={null}
              paymentsOpen={wallet.paymentsOpen}
              current={wallet.plan}
              onBuy={(item) => void purchase(item)}
              busy={busy}
            />
            <div className={styles.pair}>
              <section className={`${screen.panel} ${styles.panel}`} aria-label="Your credits">
                <p className={styles.current}>
                  You are on <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{current?.name ?? wallet.plan}</Chip> with {formatCredits(wallet.balance)}.
                </p>
                <CreditsGauge wallet={wallet} />
                <RenewalHalted wallet={wallet} />
              </section>
              <section className={`${screen.panel} ${styles.panel}`} aria-label="How paying works">
                <h2>How paying works</h2>
                <p>Paying means you accept our Terms. You can cancel Pro any time in the app, and the Refunds policy says when money comes back.</p>
                <PolicyLinks label="Policies" className={styles.links} />
              </section>
            </div>
          </>
        ) : (
          <div className={`${screen.panel} ${styles.panel}`}>
            {failed ? <ErrorState message="Could not load the plans." onRetry={() => void refreshBilling()} /> : <Skeleton rows={6} />}
          </div>
        )}
      </div>
    </div>
  )
}
