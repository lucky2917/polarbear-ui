import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const PRO = {
  checkoutId: 'chk_1',
  kind: 'subscription',
  keyId: 'rzp_test_1',
  subscriptionId: 'sub_1',
  amount: 89_900,
  currency: 'INR',
  description: 'PolarBear Pro',
  prefill: { name: 'Ravi', email: 'ravi@example.com' },
  testMode: true,
}
const PACK = { ...PRO, checkoutId: 'chk_2', kind: 'payment', subscriptionId: undefined, orderId: 'order_1', amount: 9_900, description: 'PolarBear 60 credits' }
const FRESH = { plan: 'pro_monthly', balance: 1_015 }

type Script = { src: string; onload?: () => void; onerror?: () => void }
type Options = { handler: (paid: unknown) => void; modal: { ondismiss: () => void } } & Record<string, unknown>

function stubPage(checkout: { paid?: unknown; closes?: boolean; failsFirst?: unknown }, loads = true) {
  const scripts: Script[] = []
  const opened: Record<string, unknown>[] = []
  class Razorpay {
    options: Options
    failed: (response: unknown) => void = () => {}
    constructor(options: Options) {
      this.options = options
    }
    on(event: string, listener: (response: unknown) => void) {
      if (event === 'payment.failed') this.failed = listener
    }
    open() {
      const { handler, modal, ...shown } = this.options
      opened.push(shown)
      queueMicrotask(() => {
        // A failed attempt leaves Razorpay's window open for another try.
        if (checkout.failsFirst) this.failed(checkout.failsFirst)
        if (checkout.closes) modal.ondismiss()
        else handler(checkout.paid)
      })
    }
  }
  vi.stubGlobal('window', loads ? { Razorpay } : {})
  vi.stubGlobal('document', {
    cookie: 'pb_csrf=abc',
    createElement: () => ({}) as Script,
    head: {
      append: (script: Script) => {
        scripts.push(script)
        queueMicrotask(() => script.onload?.())
      },
    },
  })
  let checkouts = 0
  const fetch = vi.fn(async (path: string) => {
    const body = path === '/v0/billing/checkout' ? [PRO, PACK][checkouts++ % 2] : FRESH
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetch)
  return { scripts, opened, fetch }
}

describe('buying through Razorpay Checkout', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

  test("opens a checkout, loads Razorpay's script once, pays the checkout's subscription or order and verifies the result", async () => {
    const page = stubPage({ paid: { razorpay_payment_id: 'pay_1', razorpay_signature: 'sig_1', razorpay_subscription_id: 'sub_1' } })
    const { buy, CHECKOUT_SCRIPT } = await import('./checkout.ts')
    const { stream } = await import('../data/stream.ts')
    const reopen = vi.spyOn(stream, 'retryNow').mockImplementation(() => {})
    const { billing } = await import('../data/platform.ts')
    expect(await buy({ plan: 'pro_monthly' })).toEqual(FRESH)
    expect(page.scripts.map((s) => s.src)).toEqual([CHECKOUT_SCRIPT])
    expect(page.opened[0]).toEqual({
      key: 'rzp_test_1',
      subscription_id: 'sub_1',
      name: 'PolarBear',
      description: 'PolarBear Pro',
      prefill: { name: 'Ravi', email: 'ravi@example.com' },
    })
    const verify = page.fetch.mock.calls[1] as unknown as [string, RequestInit]
    expect(verify[0]).toBe('/v0/billing/verify')
    expect(JSON.parse(String(verify[1].body))).toEqual({ checkoutId: 'chk_1', paymentId: 'pay_1', signature: 'sig_1' })
    expect(billing.get()).toEqual(FRESH)
    expect(reopen).toHaveBeenCalledOnce()

    await buy({ pack: 'credits_60' })
    expect(page.scripts).toHaveLength(1)
    expect(page.opened[1]).toEqual({
      key: 'rzp_test_1',
      order_id: 'order_1',
      amount: 9_900,
      currency: 'INR',
      name: 'PolarBear',
      description: 'PolarBear 60 credits',
      prefill: { name: 'Ravi', email: 'ravi@example.com' },
    })
  })

  test("a failed attempt reports the bank's reason and the window stays open for another try", async () => {
    const page = stubPage({
      failsFirst: { error: { description: 'Your bank declined the payment.' } },
      paid: { razorpay_payment_id: 'pay_2', razorpay_signature: 'sig_2' },
    })
    const { buy } = await import('./checkout.ts')
    const { stream } = await import('../data/stream.ts')
    vi.spyOn(stream, 'retryNow').mockImplementation(() => {})
    const failures: string[] = []
    expect(await buy({ plan: 'pro_monthly' }, (reason) => failures.push(reason))).toEqual(FRESH)
    expect(failures).toEqual(['Your bank declined the payment.'])
    expect(page.fetch.mock.calls.map((c) => c[0])).toEqual(['/v0/billing/checkout', '/v0/billing/verify'])
  })

  test('a failed attempt without a reason still says the payment did not go through', async () => {
    stubPage({ failsFirst: {}, closes: true })
    const { buy, PaymentClosed } = await import('./checkout.ts')
    const failures: string[] = []
    await expect(buy({ pack: 'credits_60' }, (reason) => failures.push(reason))).rejects.toBeInstanceOf(PaymentClosed)
    expect(failures).toEqual(['The payment did not go through.'])
  })

  test('a closed payment window verifies nothing and says nothing', async () => {
    const page = stubPage({ closes: true })
    const { buy, PaymentClosed } = await import('./checkout.ts')
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(PaymentClosed)
    expect(page.fetch.mock.calls.map((c) => c[0])).toEqual(['/v0/billing/checkout'])
  })

  test('a result without a payment or signature verifies nothing', async () => {
    const page = stubPage({ paid: { razorpay_payment_id: 'pay_1' } })
    const { buy, PaymentClosed } = await import('./checkout.ts')
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(PaymentClosed)
    expect(page.fetch.mock.calls.map((c) => c[0])).toEqual(['/v0/billing/checkout'])
  })

  test('a script that never brings Checkout says the window could not open, and the next press tries again', async () => {
    const page = stubPage({}, false)
    const { buy, CheckoutUnavailable } = await import('./checkout.ts')
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(CheckoutUnavailable)
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(CheckoutUnavailable)
    expect(page.scripts).toHaveLength(2)
  })
})
