import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const ANSWER = 'RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30'
const ZERODHA = 'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time\nRELIANCE,INE002A01018,2026-10-30,NSE,EQ,EQ,buy,false,10,2850.50,1,1,2026-10-30T09:20:15\n'
const log = (page: Page) => page.getByRole('region', { name: 'Live log' })
const FORBIDDEN = /Qwen|vLLM|LightGBM|RunPod|Chronos|FinBERT|architecture|pipeline/i

test('E-32 the Research Desk streams real steps, shows its cost and engine status, then folds the log above the answer', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/research')
  await expect(page.getByRole('status').filter({ hasText: 'Research engine ready' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: 'Ask · usually 8 to 12 credits' }).click()
  await expect(log(page)).toContainText('Looking up daily prices for RELIANCE')
  await expect(page.getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  await expect(log(page).getByRole('button', { name: /4 steps · 4 of 4 match/ })).toBeVisible()
  await expect(log(page)).toContainText('Spent: 10 credits')
  expect(errors).toEqual([])
})

test('E-32 a short balance opens a calm sheet with the balance, Pro and the packs, never an error', async ({ page }) => {
  await signIn(page, { query: 'plan=free&credits=0' })
  await visit(page, '/research')
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: /^Ask · / }).click()
  const sheet = page.getByRole('dialog', { name: 'You are out of credits' })
  await expect(sheet).toContainText('You are out of credits.')
  await expect(sheet).toContainText('Your balance: 0 credits')
  await expect(sheet).toContainText('Best value')
  await expect(sheet).toContainText('60 credits for ₹99, never expiring.')
  await expect(sheet.getByRole('link', { name: 'See plans and packs' })).toHaveAttribute('href', '/pricing')
  await expect(log(page)).toHaveCount(0)
  await expect(page.getByRole('form', { name: 'Question' }).getByRole('alert')).toHaveCount(0)
})

test('E-32 a resume refused for credits opens the sheet and keeps the question paused', async ({ page }) => {
  await signIn(page, { query: 'plan=free&credits=3' })
  await visit(page, '/research')
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: /^Ask · / }).click()
  await expect(page.getByText('Paused: you are out of credits. Your progress is saved for 24 hours.')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByRole('dialog', { name: 'You are out of credits' })).toBeVisible()
  await page.getByRole('dialog', { name: 'You are out of credits' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Paused: you are out of credits. Your progress is saved for 24 hours.')).toBeVisible()
  await expect(log(page)).toContainText('Spent so far: 3 credits')
})

test('E-32 the strategy draft and the backtest stream their steps; a refused idea ends on its failed step', async ({ page }) => {
  await signIn(page)
  await visit(page, '/strategies')
  const idea = page.getByRole('region', { name: 'Idea' })
  await idea.getByRole('textbox', { name: 'Describe your idea' }).fill('Buy a dip in an uptrend')
  await idea.getByRole('button', { name: /^Write the rule · usually 8 to 12 credits/ }).click()
  await expect(idea.getByRole('region', { name: 'Live log' })).toContainText('Reading your idea')
  await expect(idea.getByRole('region', { name: 'Live log' }).getByRole('button', { name: /2 steps/ })).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Run backtest · free' }).click()
  await expect(log(page).last()).toContainText('Reading daily NSE prices')
  await expect(page.getByRole('region', { name: 'Verdict' })).toBeVisible({ timeout: 20_000 })
  await expect(log(page).last().getByRole('button', { name: /6 steps/ })).toBeVisible()

  await idea.getByRole('textbox', { name: 'Describe your idea' }).fill('Buy when tomorrow is up')
  await idea.getByRole('button', { name: /^Write the rule/ }).click()
  await expect(idea.getByRole('region', { name: 'Live log' }).getByRole('listitem').filter({ hasText: 'Checking that the rule can run' })).toContainText('failed')
  await expect(idea.getByRole('alert')).toContainText("it needs tomorrow's price")
})

test('E-32 a free plan pays 3 credits a backtest and its first Trade check is free', async ({ page }) => {
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/strategies')
  await expect(page.getByRole('button', { name: 'Run backtest · 3 credits' })).toBeVisible()
  await visit(page, '/trades')
  await expect(page.getByText('Up to 2 MB · your first check is free')).toBeVisible()
})

test('E-32 Trade check streams its steps, and a file it cannot read ends on the failed step', async ({ page }) => {
  await signIn(page)
  await visit(page, '/trades')
  await page.getByLabel('Drop your tradebook CSV here, or choose a file').setInputFiles({ name: 'mine.csv', mimeType: 'text/csv', buffer: Buffer.from(ZERODHA) })
  await expect(log(page)).toContainText('Matching buys and sells into round trips')
  await expect(page.getByRole('region', { name: 'Report' })).toBeVisible({ timeout: 20_000 })
  await page.getByLabel('Drop your tradebook CSV here, or choose a file').setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('symbol,qty\n') })
  await expect(log(page).getByRole('listitem').filter({ hasText: 'Reading your tradebook' })).toContainText('failed')
  await expect(page.getByRole('region', { name: 'Not checked' })).toContainText('The file could not be checked')
})

test('E-33 the wallet opens from the balance with the plan, packs that wait for payments, and every change', async ({ page }) => {
  await signIn(page, { query: 'plan=free' })
  await page.getByRole('button', { name: /^Credits: 15\./ }).click()
  const wallet = page.getByRole('dialog', { name: 'Your wallet' })
  await expect(wallet.getByRole('region', { name: 'Manage plan' })).toContainText('Free plan')
  await expect(wallet.getByRole('link', { name: /See Pro/ })).toHaveAttribute('href', '/pricing')
  const packs = wallet.getByRole('region', { name: 'Credit packs' })
  await expect(packs.getByRole('button', { name: 'Payments open soon' })).toHaveCount(2)
  for (const b of await packs.getByRole('button', { name: 'Payments open soon' }).all()) await expect(b).toBeDisabled()
  await expect(wallet.getByRole('region', { name: 'History' }).getByRole('listitem')).toContainText(['Free credits+15'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('button', { name: 'Manage plan' }).click()
  await expect(wallet).toBeVisible()
})

test('E-34 the Track record shows each product with its record and freshness, and no member page names a model or its machinery', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/track-record')
  for (const name of ['Morning Edge', 'Big-move warnings', 'Research Desk', 'Strategy Builder', 'Trading agent']) {
    await expect(page.getByRole('region', { name })).toBeVisible()
  }
  await expect(page.getByRole('region', { name: 'Morning Edge' })).toContainText('Sessions scored')
  await expect(page.getByRole('region', { name: 'Strategy Builder' })).toContainText(/\d+ of \d+/)
  for (const path of ['/track-record', '/predictions', '/predictions/RELIANCE', '/agent', '/research', '/strategies']) {
    await visit(page, path)
    expect(await page.locator('main').innerText(), path).not.toMatch(FORBIDDEN)
  }
  expect(errors).toEqual([])
})

test('E-35 with a phone check on, a new person claims the free credits with a code', async ({ page }) => {
  await page.goto('/v0/auth/dev?user=new&sms=1')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verify your phone to get 15 free credits')
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('99999 99999')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('alert')).toHaveText('This number has already had its free trial.')
  await page.getByRole('textbox', { name: 'Mobile number' }).fill('+91 98765-43210')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('button', { name: /^Send a new code in \d+ s$/ })).toBeDisabled()
  await page.getByRole('textbox', { name: 'The 6-digit code we sent' }).fill('111111')
  await page.getByRole('button', { name: 'Verify and claim' }).click()
  await expect(page.getByRole('alert')).toHaveText('That code is not right; 4 tries left.')
  await page.getByRole('textbox', { name: 'The 6-digit code we sent' }).fill('246810')
  await page.getByRole('button', { name: 'Verify and claim' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('15 free credits are yours.')
})

test('E-36 Your PolarBear shows what it remembers, and clearing the topics clears them', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('button', { name: 'Your PolarBear' }).click()
  await expect(page).toHaveURL('/you')
  await expect(page.getByText('Polar knows your style, your watchlist and your strategies.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your style' })).toContainText('Some experience')
  const topics = page.getByRole('region', { name: 'Recent topics' })
  await expect(topics).toContainText('RELIANCE this year')
  await topics.getByRole('button', { name: 'Clear topics' }).click()
  await expect(topics).toContainText('Nothing yet.')
})
