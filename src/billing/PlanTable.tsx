// The plans, the credit packs and what each action costs, all as the engine sends them (design section 10,
// contract section 9): the UI never holds a price, a cost or a feature list.

import type { ReactNode } from 'react'
import { Button, LinkButton } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import type { CheckoutItem, CreditCosts, CreditPack, Plan, PlanId } from '../data/contract.ts'
import { formatCreditRange, formatCredits, formatMoney, formatQty, formatRupees } from '../format.ts'
import styles from './PlanTable.module.css'

const PER = { month: 'a month', year: 'a year' } as const

export const CLOSED_REASON = 'We are choosing a payment provider. Until then, everything runs on free credits.'

/** What each Pro feature gives, in one honest line. The deep-thinking line claims nothing until it is measured. */
export const FEATURE_LINES: Record<string, string> = {
  deepThinking: 'Deep thinking: thinks deeper on harder questions',
  fullPredictions: 'Every likely leader and laggard, not just the top 5',
  liveAlerts: 'Alerts the moment they happen, not 30 minutes later',
  unlimitedBacktests: 'Backtests at no credit cost',
  unlimitedTradeChecks: 'Every Trade check free',
}

/** What each action costs on the free plan, and what Pro changes. Questions are paid by effort, so they show a range. */
export function costRows(costs: CreditCosts, proFeatures: readonly string[]): [string, string][] {
  // A cost already at nothing (the person is on Pro) is simply free.
  const priced = (cost: number, feature: string, first = '') =>
    cost === 0 ? formatCredits(0) : `${first}${formatCredits(cost)}${proFeatures.includes(feature) ? ', free on Pro' : ''}`
  return [
    ['Research Desk question', `Usually ${formatCreditRange(costs.ask)}; ${formatCreditRange(costs.askThinking)} with deep thinking on Pro`],
    ['Strategy draft from an idea', `Usually ${formatCreditRange(costs.draft)}; ${formatCreditRange(costs.draftThinking)} with deep thinking on Pro`],
    ['Backtest', priced(costs.backtest, 'unlimitedBacktests')],
    ['Trade check', priced(costs.tradeCheck, 'unlimitedTradeChecks', costs.firstTradeCheckFree ? 'First one free, then ' : '')],
  ]
}

/** Rupees a credit, so Pro and the packs can be compared on the same footing. */
const perCredit = (pricePaise: number, credits: number) => `${formatMoney(Math.round(pricePaise / credits))} a credit`

function Unavailable() {
  return <Button variant="secondary" size={40} disabled title={CLOSED_REASON}>Payments open soon</Button>
}

type Props = {
  plans: Plan[]
  packs: CreditPack[]
  costs: CreditCosts
  freeAction: ReactNode
  paymentsOpen: boolean
  /** The signed-in person's plan; without it (the landing) a buy button asks them to sign in. */
  current?: PlanId
  onBuy?: (item: CheckoutItem) => void
  /** The plan or pack whose payment is opening. */
  busy?: string
}

export function PlanTable({ plans, packs, costs, freeAction, paymentsOpen, current, onBuy, busy }: Props) {
  const byId = new Map(plans.map((p) => [p.id, p]))
  const free = byId.get('free')
  const monthly = byId.get('pro_monthly')
  const yearly = byId.get('pro_yearly')
  const founding = byId.get('founding')
  const foundingOpen = founding && (founding.seatsLeft ?? 0) > 0
  const onPro = current !== undefined && current !== 'free'
  const opening = (id: string) => (busy === id ? 'Opening payment' : undefined)
  const proPrice = foundingOpen ? founding.pricePaise : monthly?.pricePaise
  return (
    <div className={styles.wrap}>
      <div className={styles.table}>
        {free && (
          <section className={styles.plan} aria-label={free.name}>
            <h3 className={styles.name}>{free.name}</h3>
            <p className={styles.price}>{formatRupees(free.pricePaise)}</p>
            <p className={styles.grant}>
              {free.signupCredits !== null && `${formatQty(free.signupCredits)} credits to try`}
              {free.monthlyCredits > 0 && `, ${formatQty(free.monthlyCredits)} more every month`}
            </p>
            <ul className={styles.features}>
              <li>The top 5 likely leaders and laggards each morning</li>
              <li>Markets, charts and paper trading</li>
              <li>{formatQty(free.limits.watchlists)} watchlist of {formatQty(free.limits.symbolsPerList)} symbols</li>
            </ul>
            <div className={styles.action}>{freeAction}</div>
          </section>
        )}
        {monthly && (
          <section className={`${styles.plan} ${styles.pro}`} aria-label={monthly.name}>
            <div className={styles.nameRow}>
              <h3 className={styles.name}>{monthly.name}</h3>
              <Chip tone="aurora">Best value</Chip>
            </div>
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
            <p className={styles.grant}>
              {formatQty(monthly.monthlyCredits)} credits every month
              {proPrice !== undefined && <span className={styles.rate}>, about {perCredit(proPrice, monthly.monthlyCredits)}</span>}
            </p>
            <ul className={styles.features}>
              {monthly.features.filter((f) => FEATURE_LINES[f]).map((f) => <li key={f}>{FEATURE_LINES[f]}</li>)}
              <li>{formatQty(monthly.limits.watchlists)} watchlists of {formatQty(monthly.limits.symbolsPerList)} symbols</li>
            </ul>
            {!paymentsOpen ? (
              <div className={styles.action}><Unavailable /></div>
            ) : onPro ? (
              <p className={styles.note}>You are on Pro.</p>
            ) : onBuy ? (
              <div className={styles.action}>
                <Button variant="primary" size={40} disabled={busy !== undefined} onClick={() => onBuy({ plan: foundingOpen ? 'founding' : 'pro_monthly' })}>
                  {opening(foundingOpen ? 'founding' : 'pro_monthly') ?? (foundingOpen ? 'Take a founding seat' : 'Get Pro')}
                </Button>
                {yearly && (
                  <Button variant="secondary" size={40} disabled={busy !== undefined} onClick={() => onBuy({ plan: 'pro_yearly' })}>
                    {opening('pro_yearly') ?? 'Pay yearly'}
                  </Button>
                )}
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
                      {opening(pack.id) ?? 'Buy'}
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
      <dl className={styles.costs} aria-label="What each action costs">
        {costRows(costs, monthly?.features ?? []).map(([action, cost]) => (
          <div key={action}>
            <dt>{action}</dt>
            <dd>{cost}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
