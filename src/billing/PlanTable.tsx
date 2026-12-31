// The plans and the credit packs, as the engine sends them (design section 10, contract section 9): the UI never
// holds a price or a feature list.

import type { ReactNode } from 'react'
import { Button, LinkButton } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import type { CheckoutItem, CreditPack, Feature, Plan, PlanId } from '../data/contract.ts'
import { formatMoney, formatQty, formatRupees } from '../format.ts'
import styles from './PlanTable.module.css'

export const CLOSED_REASON = 'We are choosing a payment provider. Until then, everything runs on free credits.'

/** What each Pro feature gives, in one honest line. The deep-thinking line claims nothing until it is measured. */
export const FEATURE_LINES: Record<Feature, string> = {
  deepThinking: 'Deep thinking: thinks deeper on harder questions',
  fullPredictions: 'Every expected outperformer and underperformer, not just the top 5, with the live score',
  liveAlerts: 'Alerts the moment they happen, not 30 minutes later',
  liveAgents: 'Live AI trading: our agents trade on paper, every order with its reason',
  fullTradeCheck: 'Every Trade review finding, F&O habits and your month by month',
}

/** Rupees a credit, so Pro and the packs can be compared on the same footing. */
const perCredit = (pricePaise: number, credits: number) => `${formatMoney(Math.round(pricePaise / credits))} a credit`

function Unavailable() {
  return <Button variant="secondary" size={40} disabled title={CLOSED_REASON}>Payments open soon</Button>
}

type Props = {
  plans: Plan[]
  packs: CreditPack[]
  freeAction: ReactNode
  paymentsOpen: boolean
  /** The signed-in person's plan; without it (the landing) a buy button asks them to sign in. */
  current?: PlanId
  onBuy?: (item: CheckoutItem) => void
  /** The plan or pack whose payment is opening. */
  busy?: string
}

export function PlanTable({ plans, packs, freeAction, paymentsOpen, current, onBuy, busy }: Props) {
  const byId = new Map(plans.map((p) => [p.id, p]))
  const free = byId.get('free')
  const pro = byId.get('pro_monthly')
  const onPro = current === 'pro_monthly'
  return (
    <div className={styles.wrap}>
      <div className={styles.table}>
        {free && (
          <section className={styles.plan} aria-label={free.name}>
            <h3 className={styles.name}>{free.name}</h3>
            <p className={styles.price}>{formatRupees(free.pricePaise)}</p>
            <p className={styles.grant}>{free.signupCredits !== null && `${formatQty(free.signupCredits)} credits, once, to try`}</p>
            <ul className={styles.features}>
              <li>The top 5 expected outperformers and underperformers each morning</li>
              <li>Markets, charts and paper trading</li>
              <li>{formatQty(free.limits.watchlists)} watchlist of {formatQty(free.limits.symbolsPerList)} symbols</li>
            </ul>
            <div className={styles.action}>{freeAction}</div>
          </section>
        )}
        {pro && (
          <section className={`${styles.plan} ${styles.pro}`} aria-label={pro.name}>
            <div className={styles.nameRow}>
              <h3 className={styles.name}>{pro.name}</h3>
              <Chip tone="aurora">Best value</Chip>
            </div>
            <p className={styles.price}>
              {formatRupees(pro.pricePaise)} <span className={styles.per}>a month</span>
            </p>
            <p className={styles.grant}>
              {formatQty(pro.monthlyCredits)} credits each paid month<span className={styles.rate}>, about {perCredit(pro.pricePaise, pro.monthlyCredits)}</span>
            </p>
            <p className={styles.note}>A month's credits end with that month; they do not roll over.</p>
            <ul className={styles.features}>
              {pro.features.filter((f) => FEATURE_LINES[f]).map((f) => <li key={f}>{FEATURE_LINES[f]}</li>)}
              <li>{formatQty(pro.limits.watchlists)} watchlists of {formatQty(pro.limits.symbolsPerList)} symbols</li>
            </ul>
            {!paymentsOpen ? (
              <div className={styles.action}><Unavailable /></div>
            ) : onPro ? (
              <p className={styles.note}>You are on Pro.</p>
            ) : onBuy ? (
              <div className={styles.action}>
                <Button variant="primary" size={40} disabled={busy !== undefined} onClick={() => onBuy({ plan: 'pro_monthly' })}>
                  {busy === 'pro_monthly' ? 'Opening payment' : 'Get Pro'}
                </Button>
              </div>
            ) : (
              <div className={styles.action}><LinkButton variant="primary" size={40} href="/signin">Sign in to get Pro</LinkButton></div>
            )}
          </section>
        )}
        {packs.length > 0 && (
          <section className={styles.plan} aria-label="Credit packs">
            <h3 className={styles.name}>Credit packs</h3>
            <ul className={styles.packs}>
              {packs.map((pack) => (
                <li key={pack.id} aria-label={pack.name}>
                  <span className={styles.packPrice}>{formatRupees(pack.pricePaise)}</span>
                  <span>{formatQty(pack.credits)} credits</span>
                  <span className={styles.rate}>{perCredit(pack.pricePaise, pack.credits)}</span>
                  {paymentsOpen && onBuy && (
                    <Button variant="secondary" size={28} disabled={busy !== undefined} onClick={() => onBuy({ pack: pack.id })}>
                      {busy === pack.id ? 'Opening payment' : 'Buy'}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className={styles.note}>Credits from a pack never expire. Pro gives more for less, with its features.</p>
            {!paymentsOpen ? (
              <div className={styles.action}><Unavailable /></div>
            ) : !onBuy && (
              <div className={styles.action}><LinkButton variant="secondary" size={40} href="/signin">Sign in to buy credits</LinkButton></div>
            )}
          </section>
        )}
      </div>
      {!paymentsOpen && <p className={styles.reason}>{CLOSED_REASON}</p>}
    </div>
  )
}
