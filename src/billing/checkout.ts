// Payments through Zoho Payments (contract, engine payments): the engine opens a checkout, Zoho's widget takes the
// payment or sets up the plan's mandate, and the engine verifies it before anything changes. The widget's script
// loads only when the person presses a buy button, so no page pays for it otherwise (D-94).

import { request } from '../data/api.ts'
import type { Billing, Checkout, CheckoutItem } from '../data/contract.ts'
import { billing } from '../data/platform.ts'
import { stream } from '../data/stream.ts'

export const WIDGET_SCRIPT = 'https://static.zohocdn.com/zpay/zpay-js/v1/zpayments.js'

type WidgetResult = { payment_id?: string; signature?: string }
type WidgetOptions = { account_id: string; domain: string; otherOptions: { api_key: string; is_test_mode: boolean } }
type PaymentRequest = { amount: string; currency_code: string; payments_session_id: string; description: string }
type Widget = { requestPaymentMethod: (request: PaymentRequest) => Promise<WidgetResult>; close?: () => void }
type WidgetClass = new (options: WidgetOptions) => Widget

/** The person closed the payment window; nothing was paid, so nothing is said. */
export class PaymentClosed extends Error {}

/** Zoho's script could not be loaded, so the payment window cannot open. */
export class WidgetUnavailable extends Error {}

const NO_WIDGET = 'The payment window could not open. Try again.'

let loading: Promise<WidgetClass> | undefined

/** Zoho's widget class, its script added to the page the first time it is needed. */
export function loadWidget(): Promise<WidgetClass> {
  loading ??= new Promise<WidgetClass>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = WIDGET_SCRIPT
    script.async = true
    script.onload = () => {
      const found = (window as { ZPayments?: WidgetClass }).ZPayments
      if (found) resolve(found)
      else reject(new WidgetUnavailable(NO_WIDGET))
    }
    script.onerror = () => reject(new WidgetUnavailable(NO_WIDGET))
    document.head.append(script)
  }).catch((error: unknown) => {
    // A failed load is not kept, so the next press tries again.
    loading = undefined
    throw error
  })
  return loading
}

/** Buys a plan or a pack: the checkout, the widget, then the engine's check. The fresh wallet replaces the old one. */
export async function buy(item: CheckoutItem): Promise<Billing> {
  const checkout = await request<Checkout>('POST', '/v0/billing/checkout', item)
  const ZPayments = await loadWidget()
  const widget = new ZPayments({
    account_id: checkout.widget.accountId,
    domain: checkout.widget.domain,
    otherOptions: { api_key: checkout.widget.apiKey, is_test_mode: checkout.widget.testMode },
  })
  let result: WidgetResult
  try {
    result = await widget.requestPaymentMethod({
      amount: checkout.amount,
      currency_code: checkout.currency,
      payments_session_id: checkout.paymentsSessionId,
      description: checkout.description,
    })
  } catch {
    throw new PaymentClosed('The payment window was closed.')
  } finally {
    widget.close?.()
  }
  if (!result.payment_id || !result.signature) throw new PaymentClosed('The payment window was closed.')
  const fresh = await request<Billing>('POST', '/v0/billing/verify', { checkoutId: checkout.checkoutId, paymentId: result.payment_id, signature: result.signature })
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
