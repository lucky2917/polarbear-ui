import { expect, type Page } from '@playwright/test'
import type { Account, Page as Paged } from '../src/data/contract.ts'

const TEST_ACCOUNT = 'E2E'

export async function signIn(page: Page) {
  await page.goto('/v0/auth/dev')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
}

export async function api<T>(page: Page, method: string, path: string, data?: unknown): Promise<T> {
  const csrf = (await page.context().cookies()).find((c) => c.name === 'pb_csrf')?.value ?? ''
  const res = await page.request.fetch(path, { method, data, headers: { 'x-pb-csrf': csrf } })
  expect(res.ok(), `${method} ${path}: ${res.status()} ${await res.text()}`).toBeTruthy()
  return res.status() === 204 ? (undefined as T) : res.json()
}

/** The E2E paper account, reset to its starting capital and selected in the TopBar. */
export async function freshAccount(page: Page): Promise<Account> {
  const { items } = await api<Paged<Account>>(page, 'GET', '/v0/accounts')
  const account = items.find((a) => a.name === TEST_ACCOUNT)
    ?? (await api<Account>(page, 'POST', '/v0/accounts', { name: TEST_ACCOUNT, startingCapital: 10_00_000_00, profile: 'balanced' }))
  await api(page, 'POST', `/v0/accounts/${account.id}/reset`)
  await page.evaluate((id) => localStorage.setItem('pb-account', id), account.id)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Paper account' })).toContainText(TEST_ACCOUNT)
  return account
}

export const ticket = (page: Page) => page.getByRole('form', { name: 'Order ticket' })
