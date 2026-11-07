// A purchase from any button: the checkout, a calm toast when it is done, the engine's own words when it is not,
// the bank's reason when an attempt fails, and nothing when the person simply closed the payment window.

import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { Billing, CheckoutItem } from '../data/contract.ts'
import { formatQty } from '../format.ts'
import { buy, CheckoutUnavailable, PaymentClosed } from './checkout.ts'
import styles from './Wallet.module.css'

const itemId = (item: CheckoutItem) => ('plan' in item ? item.plan : item.pack)

function doneText(item: CheckoutItem, fresh: Billing): string {
  if ('plan' in item) return `You are on ${fresh.plans.find((p) => p.id === fresh.plan)?.name ?? 'Pro'} now.`
  const pack = fresh.packs.find((p) => p.id === item.pack)
  return pack ? `${formatQty(pack.credits)} credits added.` : 'Credits added.'
}

export function usePurchase() {
  const [busy, setBusy] = useState<string>()
  async function purchase(item: CheckoutItem) {
    setBusy(itemId(item))
    try {
      toast(doneText(item, await buy(item, (reason) => toast(reason, 'error'))))
    } catch (error) {
      if (error instanceof PaymentClosed) return
      toast(error instanceof ApiError || error instanceof CheckoutUnavailable ? error.message : 'Could not reach the engine.', 'error')
    } finally {
      setBusy(undefined)
    }
  }
  return { busy, purchase }
}

/** Billing `halted`: four renewal debits failed, so Pro waits for a payment (contract, engine payments). */
export function RenewalHalted({ wallet }: { wallet: Billing }) {
  const { busy, purchase } = usePurchase()
  if (wallet.status !== 'halted' || wallet.plan === 'free') return null
  const plan = wallet.plan
  return (
    <div className={styles.halted} role="alert">
      <p>Your Pro renewal could not be collected.</p>
      <Button variant="primary" size={28} disabled={busy !== undefined} onClick={() => void purchase({ plan })}>
        {busy ? 'Opening payment' : 'Pay again'}
      </Button>
    </div>
  )
}
