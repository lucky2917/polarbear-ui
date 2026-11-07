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
  await expect(verdict).toContainText("Doesn't survive charges")
  const years = page.getByRole('list', { name: 'Years' }).getByRole('listitem')
  await expect(years).toHaveCount(11)
  await expect(years.first()).toHaveText(/^-₹1\.77 L.*2016.*84 trades, -225\.7 bps a trade$/)
  await expect(years.nth(6)).toContainText('+₹4,213')
  const checks = page.getByRole('table', { name: 'Checks' }).locator('tbody tr')
  await expect(checks).toHaveCount(7)
  await expect(checks.filter({ hasText: 'Market down' })).toContainText('-77.9 bps')
  await expect(page.getByRole('region', { name: 'Stress episodes' })).toContainText('Market falls of 10% or more in the data')
  const stress = page.getByRole('table', { name: 'Stress episodes' }).locator('tbody tr')
  await expect(stress).toHaveCount(48)
  const fall = stress.filter({ hasText: '27 Jan 2023' }).locator('td')
  await expect(fall).toHaveText(['Hang Seng', '27 Jan 2023', '01 Jun 2023', '-19.71%', '+5.02%', '+1.72%', '142'])
  await expect(fall.nth(5)).toHaveAttribute('data-sign', '1')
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

test("E-20 an idea in English fills the form with the brain's rule and core's reading", async ({ page }) => {
  const errors = watchConsole(page)
  await entry(page).fill('close > sma(close, 50)')
  await page.getByRole('textbox', { name: 'Describe your idea' }).fill('buy dips in stocks above their 200-day average')
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('/v0/strategies/draft', async (route) => {
    await held
    await route.continue()
  })
  await page.getByRole('button', { name: 'Write the rule' }).click()
  await expect(page.getByRole('button', { name: 'Writing the rule' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Check rule' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Run backtest' })).toBeDisabled()
  await expect(page.getByText('This can take up to a minute.')).toBeVisible()
  release()

  await expect(entry(page)).toHaveValue('close > sma(close, 200) and rsi(2) < 10')
  await expect(page.getByLabel('From')).toHaveValue('2016-06-01')
  await expect(page.getByRole('region', { name: 'Rule check' })).toContainText('Among the 200 most traded NSE stocks at the time')
  await expect(page.getByRole('button', { name: 'Run backtest' })).toBeEnabled()
  expect(errors).toEqual([])
})

test("E-20 an idea the brain refuses shows its reason and leaves the form as it was", async ({ page }) => {
  const idea = page.getByRole('textbox', { name: 'Describe your idea' })
  await idea.fill('buy what will rise tomorrow')
  await page.getByRole('button', { name: 'Write the rule' }).click()
  await expect(page.getByRole('alert')).toHaveText("Refused: it needs tomorrow's price")
  await expect(page.getByLabel('From')).toHaveValue('2016-01-01')
  await expect(page.getByRole('region', { name: 'Rule check' })).toHaveCount(0)
  await idea.fill('buy what rose today')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('E-20 a busy research brain says so and Retry writes the rule', async ({ page }) => {
  await page.route('/v0/strategies/draft', (route) =>
    route.fulfill({ status: 503, json: { code: 'core_busy', message: 'the brain is busy with another request; try again in a few seconds' } }),
  )
  await page.getByRole('textbox', { name: 'Describe your idea' }).fill('buy dips in an uptrend')
  await page.getByRole('button', { name: 'Write the rule' }).click()
  await expect(page.getByRole('alert')).toContainText('The research brain is busy with another request. Try again in a minute.')
  await page.unroute('/v0/strategies/draft')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByLabel('From')).toHaveValue('2016-06-01')
})

const setups = (page: Page) => page.getByRole('table', { name: 'Setups' }).locator('tbody tr')

test("E-20 the playbook shows core's counts and every setup, survivors first", async ({ page }) => {
  const errors = watchConsole(page)
  await page.getByRole('tab', { name: 'Playbook' }).click()
  await expect(page.getByRole('region', { name: 'Playbook' })).toContainText('passes a false discovery test at 5% on 2016 to 2024')
  await expect(page.getByLabel('Counts').locator('div')).toHaveText(['Tried47', 'Found16', 'Survive12'])
  await expect(setups(page)).toHaveCount(47)
  const first = setups(page).first()
  await expect(first).toContainText('Overbought short')
  await expect(first).toContainText('when the 5-day return in percent is above 6 and the 2-day RSI is above 95')
  await expect(first.locator('td').nth(1)).toHaveText('+20.9 bps')
  await expect(first.locator('td').nth(1)).toHaveAttribute('data-sign', '1')
  await expect(first.locator('td').nth(2)).toHaveText('8.20')
  await expect(first.locator('td').nth(4)).toHaveText('+14.2 bps')
  await expect(first.locator('td').nth(5)).toHaveText('-16.28%')
  await expect(first.locator('td').nth(6)).toHaveText('Survives')
  await expect(setups(page).nth(11)).toContainText('Survives')
  await expect(setups(page).nth(12)).toContainText('Upper-band fade')
  await expect(setups(page).nth(12)).toContainText('Found, fails later')
  await expect(setups(page).last()).toContainText('Not found')
  expect(errors).toEqual([])
})

test("E-20 Open in builder fills the form with the setup's rule and core's reading", async ({ page }) => {
  const errors = watchConsole(page)
  await page.getByRole('tab', { name: 'Playbook' }).click()
  await setups(page).first().getByRole('button', { name: 'Open in builder' }).click()
  await expect(page.getByRole('tab', { name: 'Builder' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Overbought short')
  await expect(entry(page)).toHaveValue('ret(5) > 6 and rsi(2) > 95')
  await expect(page.getByRole('radio', { name: 'Short' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Intraday' })).toBeChecked()
  await expect(page.getByLabel('From')).toHaveValue('2016-06-01')
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('2026-10-30')
  await expect(page.getByRole('region', { name: 'Rule check' })).toContainText('when the 5-day return in percent is above 6')
  const sent = page.waitForRequest('**/v0/strategies/backtest')
  await page.getByRole('button', { name: 'Run backtest' }).click()
  expect((await sent).postDataJSON().rule).toEqual({
    name: 'Overbought short',
    entry: 'ret(5) > 6 and rsi(2) > 95',
    side: 'short',
    product: 'intraday',
    universeTop: 200,
    holdDays: 5,
    rank: 'turnover',
    slots: 10,
    capital: 100_000_000,
    since: '2016-06-01',
    until: '2026-10-30',
  })
  await expect(page.getByText(VERDICT)).toBeVisible()
  expect(errors).toEqual([])
})

test('E-20 an unreadable playbook says so and Retry loads it', async ({ page }) => {
  await page.route('/v0/strategies/library', (route) =>
    route.fulfill({ status: 503, json: { code: 'core_unavailable', message: "core's file could not be read" } }),
  )
  await page.getByRole('tab', { name: 'Playbook' }).click()
  await expect(page.getByRole('alert')).toContainText('The playbook could not be read.')
  await page.unroute('/v0/strategies/library')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(setups(page)).toHaveCount(47)
})

test("E-20 Start here fills the idea box with a worked example and runs nothing, and the refused one says why", async ({ page }) => {
  const errors = watchConsole(page)
  let sent = false
  page.on('request', (r) => (sent ||= r.url().includes('/v0/strategies/')))
  const start = page.getByRole('group', { name: 'Start here' })
  await expect(start.getByRole('button')).toHaveCount(3)
  await start.getByRole('button', { name: /One it refuses/ }).click()
  const idea = page.getByRole('textbox', { name: 'Describe your idea' })
  await expect(idea).toHaveValue("Buy when tomorrow's open will be higher than today's close.")
  await expect(idea).toBeFocused()
  expect(sent).toBe(false)
  await page.getByRole('button', { name: 'Write the rule', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Idea' }).getByRole('alert')).toHaveText("Refused: it needs tomorrow's price")

  await start.getByRole('button', { name: /Good until charges/ }).click()
  await page.getByRole('button', { name: 'Write the rule', exact: true }).click()
  const card = page.getByRole('region', { name: 'Rule check' })
  await expect(card.getByRole('heading')).toHaveText('dip in an uptrend')
  await expect(card).toContainText('close > sma(close, 200) and rsi(2) < 10')
  await expect(card.getByRole('status')).toContainText('Among the 200 most traded NSE stocks at the time')
  await page.getByRole('button', { name: 'Run backtest' }).click()
  await expect(page.getByRole('region', { name: 'Verdict' })).toContainText("Doesn't survive charges")
  expect(errors).toEqual([])
})

test('E-20 deep thinking on a strategy draft stays Pro, even while a free plan has its first deep question', async ({ page }) => {
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/strategies')
  const deep = page.getByRole('switch', { name: /Deep thinking/ })
  await expect(deep).toHaveAttribute('aria-checked', 'false')
  await deep.click()
  await expect(page.getByRole('dialog', { name: 'Deep thinking is part of Pro.' })).toBeVisible()
  await expect(deep).toHaveAttribute('aria-checked', 'false')
})
