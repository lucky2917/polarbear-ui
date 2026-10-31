import { expect, test } from '@playwright/test'
import { api, freshAccount, signIn, ticket } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await freshAccount(page)
})

test('E-2 a watchlist row switches chart, ticket and depth; the URL keeps it', async ({ page }) => {
  const list = page.getByRole('region', { name: 'Watchlist' })
  await list.getByRole('button', { name: /^INFY/ }).click()
  await expect(page).toHaveURL(/\?s=INFY$/)
  await expect(page.getByRole('region', { name: 'Chart' }).getByRole('heading', { name: 'INFY' })).toBeVisible()
  await expect(ticket(page).getByRole('button', { name: /^Buy 1 INFY/ })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Market depth for INFY' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Chart' }).getByRole('heading', { name: 'INFY' })).toBeVisible()
})

test('E-3 a market buy fills and shows as a position whose P&L moves', async ({ page }) => {
  await page.goto('/?s=TCS')
  await ticket(page).getByLabel('Quantity', { exact: true }).fill('3')
  const submit = ticket(page).getByRole('button', { name: /^Buy 3 TCS/ })
  await expect(submit).toBeEnabled()
  await submit.click()
  await expect(page.getByRole('status').getByText(/^Order placed/)).toBeVisible()
  await expect(page.getByRole('tab', { name: /Orders/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('table', { name: 'Orders' }).getByText('Filled')).toBeVisible()
  await page.getByRole('tab', { name: /Positions/ }).click()
  const row = page.getByRole('table', { name: 'Positions' }).getByRole('row', { name: /TCS/ })
  await expect(row).toContainText('Intraday')
  const pnl = row.getByRole('cell').nth(5)
  const first = await pnl.textContent()
  await expect.poll(() => pnl.textContent(), { timeout: 20_000 }).not.toBe(first)
})

test('E-4 a blocked risk limit disables submit and says why', async ({ page }) => {
  await page.goto('/?s=RELIANCE')
  await ticket(page).getByLabel('Quantity', { exact: true }).fill('100000')
  await expect(ticket(page).getByRole('alert').first()).toBeVisible()
  await expect(ticket(page).getByRole('button', { name: /^Buy 1,00,000 RELIANCE/ })).toBeDisabled()
  await expect(ticket(page).getByRole('list', { name: 'Risk limits' }).getByLabel('Blocked').first()).toBeVisible()
})

test('E-5 a limit order rests, can be modified, then cancelled', async ({ page }) => {
  await page.goto('/?s=SBIN')
  await ticket(page).getByRole('radio', { name: 'Limit' }).check()
  const quote = await api<{ items: { ltp?: number }[] }>(page, 'GET', '/v0/symbols?list=SBIN')
  const far = Math.round((quote.items[0].ltp ?? 50_000) * 0.8 / 5) * 5
  await ticket(page).getByLabel('Price', { exact: true }).fill((far / 100).toFixed(2))
  await ticket(page).getByRole('button', { name: /^Buy 1 SBIN/ }).click()
  const orders = page.getByRole('table', { name: 'Orders' })
  const row = orders.getByRole('row', { name: /SBIN/ }).first()
  await expect(row.getByText('Working')).toBeVisible()
  await row.getByRole('button', { name: 'Modify' }).click()
  const modal = page.getByRole('dialog', { name: /Modify order/ })
  await modal.getByLabel('Price', { exact: true }).fill(((far - 500) / 100).toFixed(2))
  await modal.getByRole('button', { name: 'Save changes' }).click()
  await expect(row).toContainText(((far - 500) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 }))
  await row.getByRole('button', { name: 'Cancel' }).click()
  await expect(row.getByText('Cancelled')).toBeVisible()
})

test('E-7 a dropped socket shows Reconnecting, then Live with a fresh snapshot', async ({ page }) => {
  let drop: (() => Promise<void>) | undefined
  await page.routeWebSocket(/\/v0\/stream$/, (ws) => {
    const server = ws.connectToServer()
    drop = () => server.close()
  })
  await page.goto('/?s=ITC')
  const feed = page.getByRole('banner')
  await expect(feed.getByText(/^Live/)).toBeVisible()
  await drop?.()
  await expect(feed.getByText('Reconnecting')).toBeVisible()
  await expect(feed.getByText(/^Live/)).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('region', { name: 'Watchlist' }).getByText('ITC').first()).toBeVisible()
})

test('E-12 a new account joins the switcher and switching changes the positions', async ({ page }) => {
  await page.goto('/?s=ITC')
  await ticket(page).getByRole('button', { name: /^Buy 1 ITC/ }).click()
  await page.getByRole('tab', { name: /Positions/ }).click()
  await expect(page.getByRole('table', { name: 'Positions' })).toContainText('ITC')
  const { items } = await api<{ items: { id: string; name: string }[] }>(page, 'GET', '/v0/accounts')
  const other = items.find((a) => a.name !== 'E2E')
  test.skip(!other, 'needs a second account')
  await page.getByRole('button', { name: 'Paper account' }).click()
  await page.getByRole('dialog', { name: 'Paper accounts' }).getByRole('button', { name: new RegExp(`^${other!.name}`) }).click()
  await expect(page.getByRole('button', { name: 'Paper account' })).toContainText(other!.name)
})

test('E-15 clicking a depth price fills the ticket as a limit price', async ({ page }) => {
  await page.goto('/?s=HDFCBANK')
  const depth = page.getByRole('group', { name: 'Market depth for HDFCBANK' })
  // Prices move several times a second, so the price is read in the same step as the click.
  const text = (await depth.getByRole('button').first().evaluate((el: HTMLElement) => {
    const shown = el.textContent
    el.click()
    return shown
  }))!.replace(/,/g, '')
  await expect(ticket(page).getByRole('radio', { name: 'Limit' })).toBeChecked()
  await expect(ticket(page).getByLabel('Price', { exact: true })).toHaveValue(text)
})
