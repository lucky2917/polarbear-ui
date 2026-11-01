// The plans, the credit pack and what each action costs, all as the engine sends them (design section 10):
// the UI never holds a price or a cost.

import type { ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import type { CreditCosts, CreditPack, Plan } from '../data/contract.ts'
import { formatCredits, formatQty, formatRupees } from '../format.ts'
import styles from './PlanTable.module.css'

const PER = { month: 'a month', year: 'a year' } as const

export const CLOSED_REASON = 'We are choosing a payment provider. Until then, everything runs on free credits.'

/** What each action costs, in the order people meet them. */
export function costRows(costs: CreditCosts): [string, number][] {
  return [
    ['Research Desk question', costs.ask],
    ['Strategy draft from an idea', costs.draft],
    ['Backtest', costs.backtest],
    ['Trade check', costs.tradeCheck],
  ]
}

function Unavailable() {
  return <Button variant="secondary" size={40} disabled title={CLOSED_REASON}>Payments open soon</Button>
}

type Props = { plans: Plan[]; packs: CreditPack[]; costs: CreditCosts; freeAction: ReactNode }

export function PlanTable({ plans, packs, costs, freeAction }: Props) {
  const byId = new Map(plans.map((p) => [p.id, p]))
  const free = byId.get('free')
  const monthly = byId.get('pro_monthly')
  const yearly = byId.get('pro_yearly')
  const founding = byId.get('founding')
  const foundingOpen = founding && (founding.seatsLeft ?? 0) > 0
  const pack = packs[0]
  // Packs carry no availability of their own: they open with payments, as the paid plans do.
  const paymentsOpen = monthly?.available ?? false
  return (
    <div className={styles.wrap}>
      <div className={styles.table}>
        {free && (
          <section className={styles.plan} aria-label={free.name}>
            <h3 className={styles.name}>{free.name}</h3>
            <p className={styles.price}>{formatRupees(free.pricePaise)}</p>
            <p className={styles.grant}>
              {free.signupCredits !== null && `${formatQty(free.signupCredits)} credits to start, `}
              {formatQty(free.monthlyCredits)} more every month
            </p>
            <p className={styles.note}>Trade check, predictions, markets and paper trading cost nothing.</p>
            <div className={styles.action}>{freeAction}</div>
          </section>
        )}
        {monthly && (
          <section className={`${styles.plan} ${styles.pro}`} aria-label={monthly.name}>
            <h3 className={styles.name}>{monthly.name}</h3>
            {foundingOpen ? (
              <>
                <p className={styles.price}>
                  {formatRupees(founding.pricePaise)} <span className={styles.per}>{founding.interval && PER[founding.interval]}</span>{' '}
                  <s className={styles.struck} aria-label={`was ${formatRupees(monthly.pricePaise)}`}>{formatRupees(monthly.pricePaise)}</s>
                </p>
                <p className={styles.founding}>
                  Founding price, kept for as long as you stay subscribed. {formatQty(founding.seatsLeft ?? 0)} founding seats left.
                </p>
              </>
            ) : (
              <p className={styles.price}>
                {formatRupees(monthly.pricePaise)} <span className={styles.per}>{monthly.interval && PER[monthly.interval]}</span>
              </p>
            )}
            {yearly && <p className={styles.note}>Or {formatRupees(yearly.pricePaise)} {yearly.interval && PER[yearly.interval]}.</p>}
            <p className={styles.grant}>{formatQty(monthly.monthlyCredits)} credits every month</p>
            {!paymentsOpen && <div className={styles.action}><Unavailable /></div>}
          </section>
        )}
        {pack && (
          <section className={styles.plan} aria-label={pack.name}>
            <h3 className={styles.name}>Credit pack</h3>
            <p className={styles.price}>{formatRupees(pack.pricePaise)}</p>
            <p className={styles.grant}>{formatQty(pack.credits)} credits that never expire</p>
            <p className={styles.note}>Top up whenever you need more, on any plan.</p>
            {!paymentsOpen && <div className={styles.action}><Unavailable /></div>}
          </section>
        )}
      </div>
      {!paymentsOpen && <p className={styles.reason}>{CLOSED_REASON}</p>}
      <dl className={styles.costs} aria-label="What each action costs">
        {costRows(costs).map(([action, cost]) => (
          <div key={action}>
            <dt>{action}</dt>
            <dd>{formatCredits(cost)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
