// Payments through Razorpay (contract, engine payments): the engine opens a checkout, Razorpay Checkout takes the
// payment for a pack's order or Pro's subscription, and the engine verifies it before anything changes. Checkout's
// script loads only when the person presses a buy button, so no page pays for it otherwise (D-94).

import { request } from '../data/api.ts'
import type { Billing, Checkout, CheckoutItem } from '../data/contract.ts'
import { billing } from '../data/platform.ts'
import { stream } from '../data/stream.ts'

export const CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

type Paid = { razorpay_payment_id?: string; razorpay_signature?: string }
type Options = {
  key: string
  order_id?: string
  subscription_id?: string
  amount?: number
  currency?: string
  name: string
  description: string
  prefill: { name: string; email: string }
  handler: (paid: Paid) => void
  modal: { ondismiss: () => void }
}
type RazorpayClass = new (options: Options) => { open: () => void }

/** The person closed the payment window; nothing was paid, so nothing is said. */
export class PaymentClosed extends Error {}

/** Razorpay's script could not be loaded, so the payment window cannot open. */
export class CheckoutUnavailable extends Error {}

const NO_CHECKOUT = 'The payment window could not open. Try again.'
const CLOSED = 'The payment window was closed.'

let loading: Promise<RazorpayClass> | undefined

/** Razorpay Checkout, its script added to the page the first time it is needed. */
function loadCheckout(): Promise<RazorpayClass> {
  loading ??= new Promise<RazorpayClass>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = CHECKOUT_SCRIPT
    script.async = true
    script.onload = () => {
      const found = (window as { Razorpay?: RazorpayClass }).Razorpay
      if (found) resolve(found)
      else reject(new CheckoutUnavailable(NO_CHECKOUT))
    }
    script.onerror = () => reject(new CheckoutUnavailable(NO_CHECKOUT))
    document.head.append(script)
  }).catch((error: unknown) => {
    // A failed load is not kept, so the next press tries again.
    loading = undefined
    throw error
  })
  return loading
}

/** Checkout's options: a pack pays its order's amount; Razorpay takes Pro's price from its subscription. */
function options(checkout: Checkout, handler: Options['handler'], ondismiss: () => void): Options {
  const paying = checkout.orderId
    ? { order_id: checkout.orderId, amount: checkout.amount, currency: checkout.currency }
    : { subscription_id: checkout.subscriptionId }
  return { key: checkout.keyId, ...paying, name: 'PolarBear', description: checkout.description, prefill: checkout.prefill, handler, modal: { ondismiss } }
}

/** Buys a plan or a pack: the checkout, Razorpay, then the engine's check. The fresh wallet replaces the old one. */
export async function buy(item: CheckoutItem): Promise<Billing> {
  const checkout = await request<Checkout>('POST', '/v0/billing/checkout', item)
  const Razorpay = await loadCheckout()
  const paid = await new Promise<Paid>((resolve, reject) => {
    new Razorpay(options(checkout, resolve, () => reject(new PaymentClosed(CLOSED)))).open()
  })
  if (!paid.razorpay_payment_id || !paid.razorpay_signature) throw new PaymentClosed(CLOSED)
  const fresh = await request<Billing>('POST', '/v0/billing/verify', {
    checkoutId: checkout.checkoutId,
    paymentId: paid.razorpay_payment_id,
    signature: paid.razorpay_signature,
  })
  billing.set(fresh)
  // The socket carries the plan's gates from when it opened; a new one applies the new plan.
  stream.retryNow()
  return fresh
}

/** Cancels at the end of the paid period; the fresh wallet says when. */
export async function cancelPlan(): Promise<Billing> {
  const fresh = await request<Billing>('POST', '/v0/billing/cancel')
  billing.set(fresh)
  return fresh
}
