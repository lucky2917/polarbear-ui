import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const ANSWER = 'RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30'
const ZERODHA = 'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time\nRELIANCE,INE002A01018,2026-10-30,NSE,EQ,EQ,buy,false,10,2850.50,1,1,2026-10-30T09:20:15\n'
const log = (page: Page) => page.getByRole('region', { name: 'Live log' })
const FORBIDDEN = /Qwen|vLLM|LightGBM|RunPod|Chronos|FinBERT|architecture|pipeline/i

test('E-32 the Research Desk streams real steps and its engine status, shows no cost, and keeps the board above the answer', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/research')
  await expect(page.getByRole('status').filter({ hasText: 'Research engine ready' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(log(page)).toContainText('Looking up daily prices for RELIANCE')
  await expect(page.getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  await expect(log(page).getByRole('listitem')).toHaveCount(5)
  await expect(log(page).getByRole('listitem').filter({ hasText: 'Checking every figure against NSE data' })).toContainText('4 of 4 match')
  await expect(page.getByRole('main')).not.toContainText(/usually|Spent|\d+ credits?/)
  expect(errors).toEqual([])
})

test('E-32 a short balance opens a calm sheet with the balance, Pro and the packs, never an error', async ({ page }) => {
  await signIn(page, { query: 'plan=free&credits=0' })
  await visit(page, '/research')
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'You are out of credits' })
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
  // Without the first question's deep thinking, its first brain call is paid and the second pauses.
  await page.getByRole('switch', { name: /Deep thinking/ }).click()
  await expect(page.getByRole('switch', { name: /Deep thinking/ })).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await page.getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(page.getByText('Paused: you are out of credits. Your progress is saved for 24 hours.')).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByRole('dialog', { name: 'You are out of credits' })).toBeVisible()
  await page.getByRole('dialog', { name: 'You are out of credits' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Paused: you are out of credits. Your progress is saved for 24 hours.')).toBeVisible()
  await expect(log(page)).not.toContainText(/Spent|credits/)
})

test('E-32 the strategy draft and the backtest stream their steps; a refused idea ends on its failed step', async ({ page }) => {
  await signIn(page)
  await visit(page, '/strategies')
  const idea = page.getByRole('region', { name: 'Idea' })
  await idea.getByRole('textbox', { name: 'Describe your idea' }).fill('Buy a dip in an uptrend')
  await idea.getByRole('button', { name: 'Write the rule', exact: true }).click()
  await expect(log(page)).toContainText('Reading your idea')
  await expect(log(page).getByRole('status')).toContainText('Done', { timeout: 20_000 })
  await expect(log(page).getByRole('listitem')).toHaveCount(2)

  await page.getByRole('button', { name: 'Run backtest', exact: true }).click()
  await expect(log(page)).toContainText('Reading daily NSE prices')
  await expect(page.getByRole('region', { name: 'Verdict' })).toBeVisible({ timeout: 20_000 })
  await expect(log(page).getByRole('listitem'), 'the board keeps every step').toHaveCount(6)

  await idea.getByRole('textbox', { name: 'Describe your idea' }).fill('Buy when tomorrow is up')
  await idea.getByRole('button', { name: /^Write the rule/ }).click()
  await expect(log(page).getByRole('listitem').filter({ hasText: 'Checking that the rule can run' })).toContainText('failed')
  await expect(idea.getByRole('alert')).toContainText("it needs tomorrow's price")
})

test('E-32 a free plan sees no service priced, even when its balance falls short, and its first Trade check is free', async ({ page }) => {
  await signIn(page, { query: 'plan=free&credits=2' })
  await visit(page, '/strategies')
  await page.getByRole('button', { name: 'Run backtest', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'You are out of credits' })
  await expect(sheet).toContainText('Your balance: 2 credits')
  await expect(sheet).not.toContainText('You need')
  await sheet.getByRole('button', { name: 'Close' }).click()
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
  await page.getByRole('button', { name: /^Credits: 30\./ }).click()
  const wallet = page.getByRole('dialog', { name: 'Your wallet' })
  await expect(wallet.getByRole('region', { name: 'Manage plan' })).toContainText('Free plan')
  await expect(wallet.getByRole('link', { name: /See Pro/ })).toHaveAttribute('href', '/pricing')
  const packs = wallet.getByRole('region', { name: 'Credit packs' })
  await expect(packs.getByRole('button', { name: 'Payments open soon' })).toHaveCount(3)
  for (const b of await packs.getByRole('button', { name: 'Payments open soon' }).all()) await expect(b).toBeDisabled()
  await expect(wallet.getByRole('region', { name: 'History' }).getByRole('listitem')).toContainText(['Free credits+30'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('button', { name: 'Manage plan' }).click()
  await expect(wallet).toBeVisible()
})

test('E-34 the Track record shows each product with its record and freshness, and no member page names a model or its machinery', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/track-record')
  for (const name of ['Morning Edge', 'Big-move warnings', 'Research Desk', 'Strategy Builder', 'Predictions in action']) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
  }
  // Backtest and live sit apart, the same size, each with its best and worst day; nothing adds them together (D-97).
  const edge = page.getByRole('region', { name: 'Morning Edge' })
  await expect(edge.getByRole('region', { name: 'Backtest' })).toContainText('Worst day04 Mar 2025 -121.1 bps')
  await expect(edge.getByRole('region', { name: 'Live' })).toContainText('Worst day26 Oct 2026 -64.9 bps')
  await expect(page.getByText('live Morning Edge sessions since 22 Oct 2026, each published before the open and scored after charges.')).toBeVisible()
  const years = edge.getByRole('list', { name: "Each year's average day" }).getByRole('link')
  await expect(years).toHaveText([/^2026Live▲ \+14\.0 bps/, /^2026Backtest▲ \+108\.9 bps/, /^2025Backtest▲ \+57\.8 bps/])
  await years.last().click()
  await expect(page).toHaveURL('/predictions/history?year=2025')
  await page.goBack()
  await expect(edge.getByRole('region', { name: 'How these days were made' })).toContainText('not a clean test')
  await expect(page.getByRole('region', { name: 'Strategy Builder' })).toContainText(/\d+ of \d+/)
  for (const path of ['/', '/track-record', '/predictions', '/predictions/RELIANCE', '/live-trading', '/research', '/strategies']) {
    await visit(page, path)
    expect(await page.locator('main').innerText(), path).not.toMatch(FORBIDDEN)
  }
  expect(errors).toEqual([])
})

test('E-35 with a phone check on, a new person claims the free credits with a code', async ({ page }) => {
  await page.goto('/v0/auth/dev?user=new&sms=1')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verify your phone to get 30 free credits')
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('30 free credits are yours.')
})

test('E-36 Your PolarBear shows what it remembers, and Clear history keeps the style and watchlist', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('button', { name: 'Your PolarBear' }).click()
  await expect(page).toHaveURL('/you')
  await expect(page.getByText('Polar knows your style, your watchlist and your strategies.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your style' })).toContainText('Some experience')
  await expect(page.getByRole('region', { name: 'Your watchlist' })).toContainText('RELIANCE, HDFCBANK')
  await expect(page.getByRole('region', { name: 'Rules you tested' })).toContainText('2-day RSI is below 10')
  const questions = page.getByRole('region', { name: 'Recent questions' })
  await expect(questions).toContainText('RELIANCE this year')
  await expect(page.getByRole('region', { name: 'Trade checks' })).toContainText('Zerodha · 01 Oct 2026 to 30 Oct 2026 · 69 round trips')
  await page.getByRole('button', { name: 'Clear history' }).click()
  await expect(questions).toContainText('Nothing yet.')
  await expect(page.getByRole('region', { name: 'Rules you tested' })).toContainText('No rules yet.')
  await expect(page.getByRole('region', { name: 'Trade checks' })).toContainText('No checks yet.')
  await expect(page.getByRole('region', { name: 'Your watchlist' })).toContainText('RELIANCE, HDFCBANK')
  await expect(page.getByRole('button', { name: 'Clear history' })).toHaveCount(0)
})

const FAKE_CHECKOUT = `window.Razorpay = class {
  constructor(options) { this.options = options; window.__rzp = { ...options, handler: undefined, modal: undefined } }
  on() {}
  open() {
    const { handler, modal } = this.options
    setTimeout(() => (window.__rzpClose ? modal.ondismiss() : handler({ razorpay_payment_id: 'pay_e2e', razorpay_signature: 'mock-signature' })), 0)
  }
}`

test('E-37 buying opens Razorpay only on the press, pays the checkout and applies Pro, a pack, a cancel and a halted renewal', async ({ page }) => {
  const razorpay: string[] = []
  page.on('request', (r) => r.url().includes('checkout.razorpay.com') && razorpay.push(r.url()))
  await page.route('https://checkout.razorpay.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE_CHECKOUT }))
  const errors = watchConsole(page)
  await signIn(page, { query: 'plan=free&payments=1' })
  await visit(page, '/pricing')
  await expect(page.getByRole('button', { name: 'Payments open soon' })).toHaveCount(0)
  expect(razorpay).toEqual([])

  await page.evaluate(() => Object.assign(window, { __rzpClose: true }))
  await page.getByRole('button', { name: 'Get Pro' }).click()
  await expect(page.getByRole('button', { name: 'Get Pro' })).toBeEnabled()
  await expect(page.getByRole('status').filter({ hasText: 'could not' })).toHaveCount(0)
  await page.evaluate(() => Object.assign(window, { __rzpClose: false }))

  await page.getByRole('button', { name: 'Get Pro' }).click()
  await expect(page.getByText('You are on Pro now.')).toBeVisible()
  expect(razorpay).toHaveLength(1)
  expect(await page.evaluate(() => (window as unknown as { __rzp: unknown }).__rzp)).toMatchObject({ key: 'rzp_test_mock', subscription_id: 'sub_chk_2', name: 'PolarBear' })
  await expect(page.getByText('You are on Pro.')).toBeVisible()

  await page.getByRole('button', { name: /^Credits: / }).click()
  const wallet = page.getByRole('dialog', { name: 'Your wallet' })
  await wallet.getByRole('button', { name: 'Add · ₹99' }).click()
  await expect(page.getByText('60 credits added.')).toBeVisible()
  await wallet.getByRole('button', { name: 'Cancel plan' }).click()
  await expect(wallet).toContainText(/Your plan ends on .+, and you will not be charged again\./)
  expect(errors).toEqual([])
})

test('E-37 a halted Pro renewal says so and pays again; closed payments keep their reason', async ({ page }) => {
  await page.route('https://checkout.razorpay.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE_CHECKOUT }))
  await signIn(page, { query: 'plan=pro&halted=1&payments=1' })
  await visit(page, '/pricing')
  const halted = page.getByRole('alert').filter({ hasText: 'Your Pro renewal could not be collected.' })
  await expect(halted).toBeVisible()
  await halted.getByRole('button', { name: 'Pay again' }).click()
  await expect(page.getByText('You are on Pro now.')).toBeVisible()
  await expect(halted).toHaveCount(0)

  await page.context().clearCookies()
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/pricing')
  for (const button of await page.getByRole('button', { name: 'Payments open soon' }).all()) await expect(button).toBeDisabled()
})
