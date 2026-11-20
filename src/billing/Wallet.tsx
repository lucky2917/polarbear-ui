// Design section 10: the wallet behind the TopBar's balance. What is left, the plan and how to manage it, when
// the next credits come, every change to the balance, and the packs, each from GET /v0/billing.

import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { CountUp } from '../components/CountUp.tsx'
import { Modal } from '../components/Modal.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError, request } from '../data/api.ts'
import type { Billing, CreditItem, Page } from '../data/contract.ts'
import { useIstDay, useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { ValueStore } from '../data/store.ts'
import { formatDate, formatQty, formatRupees, formatSession, formatStamp, MISSING } from '../format.ts'
import { ClaimCredits } from '../onboarding/ClaimCredits.tsx'
import { cancelPlan } from './checkout.ts'
import { CLOSED_REASON } from './PlanTable.tsx'
import { RenewalHalted, usePurchase } from './usePurchase.tsx'
import styles from './Wallet.module.css'

/** Whether the wallet is open; the TopBar's balance and the user menu's Manage plan open it. */
export const walletOpen = new ValueStore(false)

const REASONS: Record<CreditItem['reason'], string> = {
  signup: 'Free credits',
  monthly: 'Monthly credits',
  spend: 'Spent',
  refund: 'Refund',
  purchase: 'Credit pack',
  subscription: 'Pro credits',
  bonus: 'Bonus credits',
  expire: 'Credits ended',
  gift: 'From PolarBear',
}

const credits = (n: number) => formatQty(Math.round(n))
const signed = (n: number) => (n > 0 ? `+${formatQty(n)}` : formatQty(n))

/** The plan in one line, with its renewal or end from the engine's period. */
export function planLine(b: Pick<Billing, 'plan' | 'status' | 'periodEndT' | 'cancelAtPeriodEnd' | 'plans'>): string {
  const name = b.plans.find((p) => p.id === b.plan)?.name ?? b.plan
  if (b.plan === 'free') return 'Free plan'
  if (b.periodEndT === null) return name
  if (b.cancelAtPeriodEnd || b.status === 'cancelled') return `${name}, ends ${formatDate(b.periodEndT)}`
  if (b.status === 'halted') return `${name}, paused: the last payment did not go through`
  return `${name}, renews ${formatDate(b.periodEndT)}`
}

/** D-69: members see how long their credits last at their own pace, never what a service costs. */
export const lastsLine = (runsOutAt: string | null) => (runsOutAt === null ? undefined : `Your credits last until about ${formatSession(runsOutAt)} at your pace.`)

/** After a cancel: Pro lasts the paid period, and nothing more is charged. */
export const endsLine = (periodEndT: number) => `Your plan ends on ${formatDate(periodEndT)}, and you will not be charged again.`

/** The plan's own control: cancel it in one step once payments open, or say when it ends. */
export function PlanControl({ wallet }: { wallet: Billing }) {
  const [cancelling, setCancelling] = useState(false)
  if (wallet.cancelAtPeriodEnd && wallet.periodEndT !== null) return <p className={styles.note}>{endsLine(wallet.periodEndT)}</p>
  if (!wallet.paymentsOpen) {
    return (
      <>
        <Button variant="secondary" disabled title={CLOSED_REASON}>Cancel plan</Button>
        <p className={styles.note}>Cancelling takes one step, with no questions asked, once payments open. Nothing is charged until then.</p>
      </>
    )
  }
  async function cancel() {
    setCancelling(true)
    try {
      await cancelPlan()
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not reach the engine.', 'error')
    } finally {
      setCancelling(false)
    }
  }
  return (
    <>
      <Button variant="secondary" disabled={cancelling} onClick={() => void cancel()}>{cancelling ? 'Cancelling' : 'Cancel plan'}</Button>
      <p className={styles.note}>One step, no questions asked. Pro stays until the end of the period you paid for.</p>
    </>
  )
}

/** Every change to the balance, newest first, refunds and bonuses included, with the engine's next pages. */
export function Ledger({ first }: { first: Page<CreditItem> }) {
  const [more, setMore] = useState<CreditItem[]>([])
  const [next, setNext] = useState(first.next)
  const [failed, setFailed] = useState(false)
  const items = [...first.items, ...more]
  async function load() {
    try {
      const page = await request<Page<CreditItem>>('GET', `/v0/billing/history?cursor=${encodeURIComponent(next ?? '')}`)
      setMore((m) => [...m, ...page.items])
      setNext(page.next)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }
  const today = useIstDay()
  return (
    <section className={styles.section} aria-label="History">
      <h3 className={styles.label}>History</h3>
      {items.length === 0 ? (
        <p className={styles.note}>Nothing yet.</p>
      ) : (
        <ul className={styles.history}>
          {items.map((item, i) => (
            <li key={`${item.t}|${i}`}>
              <span className={styles.when}>{formatStamp(item.t, today)}</span>
              <span className={styles.what}>{item.reason === 'spend' ? item.detail : REASONS[item.reason]}</span>
              <span className={styles.delta} data-sign={Math.sign(item.delta)}>{signed(item.delta)}</span>
            </li>
          ))}
        </ul>
      )}
      {next && <Button variant="ghost" size={28} onClick={() => void load()}>Show more</Button>}
      {failed && <p className={styles.note} role="alert">More history could not be loaded. Try again.</p>}
    </section>
  )
}

export function Wallet() {
  const open = useValue(walletOpen)
  const wallet = useValue(billing)
  const { busy: purchasing, purchase } = usePurchase()
  const close = () => walletOpen.set(false)
  return (
    <Modal open={open} title="Your wallet" side onClose={close}>
      {!wallet ? (
        <p className={styles.note}>The wallet could not be read. {MISSING}</p>
      ) : (
        <div className={styles.wallet}>
          <section className={styles.balance} aria-label="Balance">
            <span className={styles.big}><CountUp value={wallet.balance} format={credits} /></span>
            <span className={styles.unit}>credits</span>
            {lastsLine(wallet.runsOutAt) && <p className={styles.note}>{lastsLine(wallet.runsOutAt)}</p>}
            {wallet.nextGrantAt !== null && (
              <p className={styles.note}>+{formatQty(wallet.monthlyGrant)} more on {formatSession(wallet.nextGrantAt)}.</p>
            )}
          </section>
          {wallet.trialPending && (
            <section className={styles.section} aria-label="Free credits">
              <ClaimCredits credits={wallet.plans.find((p) => p.id === 'free')?.signupCredits ?? undefined} onDone={() => undefined} skippable={false} />
            </section>
          )}
          <section className={styles.section} id="manage-plan" aria-label="Manage plan">
            <h3 className={styles.label}>Manage plan</h3>
            <p className={styles.plan}>
              <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{wallet.plans.find((p) => p.id === wallet.plan)?.name ?? wallet.plan}</Chip>
              {planLine(wallet)}
            </p>
            {wallet.plan === 'free' ? (
              <span className={styles.best}>
                <Link to="/pricing" className={styles.cta} onClick={close}>See Pro</Link>
                <Chip tone="aurora">Best value</Chip>
              </span>
            ) : (
              <PlanControl wallet={wallet} />
            )}
            <RenewalHalted wallet={wallet} />
          </section>
          <section className={styles.section} aria-label="Credit packs">
            <h3 className={styles.label}>Credit packs</h3>
            {wallet.packs.map((pack) => (
              <div key={pack.id} className={styles.pack}>
                <span>{formatQty(pack.credits)} credits, never expiring</span>
                <Button
                  variant="secondary"
                  size={28}
                  disabled={!wallet.paymentsOpen || purchasing !== undefined}
                  title={wallet.paymentsOpen ? undefined : CLOSED_REASON}
                  onClick={() => void purchase({ pack: pack.id })}
                >
                  {!wallet.paymentsOpen ? 'Payments open soon' : purchasing === pack.id ? 'Opening payment' : `Add · ${formatRupees(pack.pricePaise)}`}
                </Button>
              </div>
            ))}
            {!wallet.paymentsOpen && <p className={styles.note}>{CLOSED_REASON}</p>}
            <Link to="/pricing" className={styles.link} onClick={close}>Plans and prices</Link>
          </section>
          <Ledger key={wallet.history.items.length} first={wallet.history} />
        </div>
      )}
    </Modal>
  )
}
