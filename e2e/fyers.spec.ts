import { expect, test } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

test('the admin connects Fyers, sends a test order, sees the live day and can stop it', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/fyers')
  await expect(page.getByRole('heading', { level: 1, name: 'Fyers live trading' })).toBeVisible()
  const today = page.getByRole('region', { name: 'Today', exact: true })
  await expect(today).toContainText('Shadow')
  await expect(today).toContainText('Agent ₹10,000')

  await today.getByRole('button', { name: /^Connect Fyers/ }).click()
  await expect(page.getByText('Fyers is connected for today.')).toBeVisible()
  await expect(page).toHaveURL(/\/fyers$/)
  await expect(today).toContainText('Connected')
  await expect(today).toContainText('₹10,450')

  await today.getByRole('button', { name: 'Send test order' }).click()
  await page.getByRole('dialog', { name: 'Send a test order' }).getByRole('button', { name: 'Send it' }).click()
  await expect(today.getByRole('status')).toContainText('Order submitted successfully')
  await expect(today.getByRole('status')).toContainText('Successfully cancelled order')

  const orders = page.getByRole('region', { name: 'Orders sent today' })
  await expect(orders.getByRole('row', { name: /SBIN/ })).toContainText('Filled')
  await expect(orders.getByRole('row', { name: /ITC/ })).toContainText('Cancelled')
  await expect(page.getByRole('region', { name: 'Positions at Fyers' })).toContainText('SBIN')
  await expect(page.getByRole('region', { name: 'Log' })).toContainText('chose')

  const stop = today.getByRole('button', { name: 'Stop live trading today' })
  if (await stop.isEnabled()) {
    await stop.click()
    await page.getByRole('dialog', { name: 'Stop live trading today' }).getByRole('button', { name: 'Stop now' }).click()
    await expect(page.getByText('Live trading is stopped for today.')).toBeVisible()
  }
  await expect(page.getByRole('region', { name: 'Today', exact: true })).toContainText('stopped from this page')
  expect(errors).toEqual([])
})

test('anyone who is not an admin is sent home and never sees the Fyers page', async ({ page }) => {
  await signIn(page, { guest: true })
  await page.goto('/fyers')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Fyers live trading' })).toHaveCount(0)
})
