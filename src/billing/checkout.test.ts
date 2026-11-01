import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const CHECKOUT = {
  checkoutId: 'chk_1',
  kind: 'mandate',
  paymentsSessionId: 'ps_1',
  amount: '499.00',
  currency: 'INR',
  description: 'PolarBear Pro',
  widget: { accountId: 'acc', apiKey: 'key', domain: 'IN', testMode: true },
}
const FRESH = { plan: 'pro_monthly', balance: 1_015 }

type Script = { src: string; onload?: () => void; onerror?: () => void }

function stubPage(widget: { result?: unknown; closes?: boolean }, loads = true) {
  const scripts: Script[] = []
  const made: unknown[] = []
  const asked: unknown[] = []
  class ZPayments {
    constructor(options: unknown) {
      made.push(options)
    }
    requestPaymentMethod(request: unknown) {
      asked.push(request)
      return widget.closes ? Promise.reject(new Error('widget_closed')) : Promise.resolve(widget.result)
    }
    close() {}
  }
  vi.stubGlobal('window', loads ? { ZPayments } : {})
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
  const fetch = vi.fn(async (path: string) => {
    const body = path === '/v0/billing/checkout' ? CHECKOUT : FRESH
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetch)
  return { scripts, made, asked, fetch }
}

describe('buying through the payment widget', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

  test("opens a checkout, loads Zoho's script once, pays with the checkout's session and verifies the result", async () => {
    const page = stubPage({ result: { payment_id: 'pay_1', signature: 'sig_1' } })
    const { buy, WIDGET_SCRIPT } = await import('./checkout.ts')
    const { stream } = await import('../data/stream.ts')
    const reopen = vi.spyOn(stream, 'retryNow').mockImplementation(() => {})
    const { billing } = await import('../data/platform.ts')
    expect(await buy({ plan: 'pro_monthly' })).toEqual(FRESH)
    expect(page.scripts.map((s) => s.src)).toEqual([WIDGET_SCRIPT])
    expect(page.made).toEqual([{ account_id: 'acc', domain: 'IN', otherOptions: { api_key: 'key', is_test_mode: true } }])
    expect(page.asked).toEqual([{ amount: '499.00', currency_code: 'INR', payments_session_id: 'ps_1', description: 'PolarBear Pro' }])
    const verify = page.fetch.mock.calls[1] as unknown as [string, RequestInit]
    expect(verify[0]).toBe('/v0/billing/verify')
    expect(JSON.parse(String(verify[1].body))).toEqual({ checkoutId: 'chk_1', paymentId: 'pay_1', signature: 'sig_1' })
    expect(billing.get()).toEqual(FRESH)
    expect(reopen).toHaveBeenCalledOnce()
    await buy({ pack: 'credits_60' })
    expect(page.scripts).toHaveLength(1)
  })

  test('a closed payment window verifies nothing and says nothing', async () => {
    const page = stubPage({ closes: true })
    const { buy, PaymentClosed } = await import('./checkout.ts')
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(PaymentClosed)
    expect(page.fetch.mock.calls.map((c) => c[0])).toEqual(['/v0/billing/checkout'])
  })

  test('a script that never brings the widget says the window could not open, and the next press tries again', async () => {
    const page = stubPage({}, false)
    const { buy, WidgetUnavailable } = await import('./checkout.ts')
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(WidgetUnavailable)
    await expect(buy({ pack: 'credits_60' })).rejects.toBeInstanceOf(WidgetUnavailable)
    expect(page.scripts).toHaveLength(2)
  })
})
