import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const VERDICT = 'Does not work: it loses money after charges.'
const entry = (page: Page) => page.getByRole('textbox', { name: 'Entry condition' })

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await visit(page, '/strategies')
})

test('E-20 the builder opens on the example rule, and short makes it intraday', async ({ page }) => {
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('dip in an uptrend')
  await expect(entry(page)).toHaveValue('close > sma(close, 200) and rsi(2) < 10')
  await expect(page.getByText('Example: close > sma(close, 200) and rsi(2) < 10')).toBeVisible()
  await page.getByRole('radio', { name: 'Short' }).check()
  await expect(page.getByRole('radio', { name: 'Intraday' })).toBeChecked()
  await page.getByRole('radio', { name: 'Delivery' }).check()
  await expect(page.getByRole('radio', { name: 'Long' })).toBeChecked()
})

test("E-20 checking a rule reads it back in core's words", async ({ page }) => {
  const errors = watchConsole(page)
  await page.getByRole('button', { name: 'Check rule' }).click()
  const check = page.getByRole('region', { name: 'Rule check' })
  await expect(check).toContainText('Among the 200 most traded NSE stocks at the time')
  await entry(page).fill('close > sma(close, 50)')
  await expect(check).toHaveCount(0)
  await page.getByRole('button', { name: 'Run backtest' }).click()
  await expect(page.getByText(VERDICT)).toBeVisible()
  const checked = page.waitForResponse('**/v0/strategies/check')
  await page.getByRole('button', { name: 'Check rule' }).click()
  await checked
  await expect(page.getByRole('button', { name: 'Check rule' })).toBeEnabled()
  await expect(check, 'the report already leads with the same reading').toHaveCount(0)
  expect(errors).toEqual([])
})

test("E-20 a rule core refuses shows core's reason and no report", async ({ page }) => {
  await entry(page).fill('close > future(close, 1)')
  await page.getByRole('button', { name: 'Check rule' }).click()
  await expect(page.getByRole('alert')).toContainText("'future' is not in the function library: sma, ema")
  await entry(page).fill('close > future(close, 2)')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Run backtest' }).click()
  await expect(page.getByRole('alert')).toContainText("'future' is not in the function library")
  await expect(page.getByText(VERDICT)).toHaveCount(0)
})

test('E-20 a backtest blocks a second run, then shows the verdict, curve and tables', async ({ page }) => {
  const errors = watchConsole(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('/v0/strategies/backtest', async (route) => {
    await held
    await route.continue()
  })
  await page.getByRole('button', { name: 'Run backtest' }).click()
  await expect(page.getByRole('button', { name: 'Running backtest' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Check rule' })).toBeDisabled()
  await expect(page.getByText('This usually takes about 15 s.')).toBeVisible()
  release()

  await expect(page.getByText(VERDICT)).toBeVisible()
  const verdict = page.getByRole('region', { name: 'Verdict' })
  await expect(verdict).toContainText('-17.1 bps')
  await expect(verdict).toContainText('-64.05%')
  await expect(page.getByRole('img', { name: 'Equity through the test, after every charge' })).toBeVisible()
  const periods = page.getByRole('table', { name: 'Periods' }).locator('tbody tr')
  await expect(periods).toHaveCount(3)
  await expect(periods.filter({ hasText: 'Unseen (2026)' })).toContainText('-37.0 bps')
  await expect(page.getByRole('table', { name: 'Years' }).locator('tbody tr')).toHaveCount(11)
  const checks = page.getByRole('table', { name: 'Checks' }).locator('tbody tr')
  await expect(checks).toHaveCount(7)
  await expect(checks.filter({ hasText: 'Market down' })).toContainText('-78.5 bps')
  await expect(page.getByRole('region', { name: 'Skipped signals' })).toContainText('21,351')
  const trades = page.getByRole('table', { name: 'Recent trades' }).locator('tbody tr')
  await expect(trades).toHaveCount(200)
  await expect(trades.first()).toContainText('WELCORP')
  await expect(trades.first()).toContainText('-₹344.26')
  expect(errors).toEqual([])
})

test('E-20 a busy backtester says so and Retry runs it again', async ({ page }) => {
  await page.route('/v0/strategies/backtest', (route) =>
    route.fulfill({ status: 503, json: { code: 'core_busy', message: 'another backtest is running; try again in a few seconds' } }),
  )
  await page.getByRole('button', { name: 'Run backtest' }).click()
  await expect(page.getByRole('alert')).toContainText('Another backtest is running. Try again in a few seconds.')
  await page.unroute('/v0/strategies/backtest')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText(VERDICT)).toBeVisible()
})
