import { afterEach, expect, test, vi } from 'vitest'
import { billing, refreshBilling } from './platform.ts'

function engineAnswers(response: Response) {
  vi.stubGlobal('fetch', vi.fn(async () => response))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the wallet is null on an engine without credits, unknown after any other failure, and the balance once read', async () => {
  engineAnswers(Response.json({ code: 'not_found', message: 'no route' }, { status: 404 }))
  await refreshBilling()
  expect(billing.get()).toBeNull()

  engineAnswers(Response.json({ code: 'unavailable', message: 'down' }, { status: 503 }))
  await refreshBilling()
  expect(billing.get()).toBeUndefined()

  engineAnswers(Response.json({ balance: 50 }))
  await refreshBilling()
  expect(billing.get()).toEqual({ balance: 50 })
})
