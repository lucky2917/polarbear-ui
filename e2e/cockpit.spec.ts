import { expect, test, type Page } from '@playwright/test'
import { signIn, watchConsole } from './helpers.ts'

const ANSWER = 'RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30'
const pulse = (page: Page) => page.getByRole('region', { name: 'Market pulse' })
const drawer = (page: Page) => page.getByRole('complementary', { name: 'Ask PolarBear' })
const log = (page: Page) => drawer(page).getByRole('region', { name: 'Live log' })
const ticket = (page: Page) => page.getByRole('form', { name: 'Order ticket' })
const wide = (page: Page) => (page.viewportSize()?.width ?? 1440) >= 768

/** Signs in as someone who chose Cockpit in this browser, so `/` opens the terminal (D-104). */
async function openCockpit(page: Page, query = '') {
  await page.addInitScript(() => localStorage.setItem('pb-mode', 'cockpit'))
  await signIn(page, { query: `market=open${query ? `&${query}` : ''}` })
  await expect(page.getByRole('region', { name: 'Watchlist' })).toBeVisible()
}

/** Opens the drawer the way the person would at this width: the A key on a wide screen, the chart's button on a phone. */
async function openAsk(page: Page) {
  if (wide(page)) await page.keyboard.press('a')
  else {
    await page.getByRole('button', { name: 'RELIANCE', exact: false }).first().click()
    await page.getByRole('button', { name: 'Ask about RELIANCE' }).click()
  }
  await expect(drawer(page)).toBeVisible()
}

test('E-30 the pulse ticks the indices, shows the breadth and counts the session down from the engine', async ({ page }) => {
  const errors = watchConsole(page)
  await openCockpit(page)
  const nifty = pulse(page).getByRole('link').filter({ hasText: 'NIFTY 50' })
  await expect(nifty).not.toContainText('—')
  const first = await nifty.innerText()
  await expect.poll(() => nifty.innerText(), { timeout: 15_000 }).not.toBe(first)
  await expect(pulse(page).getByLabel(/\d+ advancing, \d+ declining of \d+/)).toBeVisible()
  await expect(pulse(page)).toContainText(/Open · \dh \d+m left/)
  await expect(page.getByRole('navigation', { name: 'Indices' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test("E-30 watchlist rows carry today's AI chips and the smart lists are read-only, gated on a free plan", async ({ page }) => {
  await openCockpit(page)
  const list = page.getByRole('region', { name: 'Watchlist' })
  await expect(list.getByRole('listitem').filter({ hasText: 'HDFCBANK' })).toContainText('Leader 3')
  await expect(list).not.toContainText(/\b(Buy|Sell) \d/)
  await list.getByRole('tab', { name: 'Likely leaders' }).click()
  await expect(list.getByRole('list', { name: 'Likely leaders' }).getByRole('listitem')).toHaveCount(25)
  await expect(list).toContainText('Likely leaders: read-only')
  await expect(list.getByRole('textbox', { name: 'Filter or add a symbol' })).toHaveCount(0)

  await page.context().clearCookies()
  await openCockpit(page, 'plan=free')
  await page.getByRole('region', { name: 'Watchlist' }).getByRole('tab', { name: 'Likely leaders' }).click()
  await expect(page.getByRole('list', { name: 'Likely leaders' }).getByRole('listitem')).toHaveCount(5)
  await expect(page.getByRole('link', { name: 'See all 25 likely leaders with Pro' })).toHaveAttribute('href', '/pricing')
})

test('E-30 the chart header rolls the price, shows the day range and the next hour band, and a symbol without history says so', async ({ page }) => {
  test.skip(!wide(page), 'the phone shows the chart after a row is chosen; covered by the phone test')
  await openCockpit(page)
  const chart = page.getByRole('region', { name: 'Chart' })
  await expect(chart.getByLabel(/^Day range [\d,.]+ to [\d,.]+$/)).toBeVisible()
  await expect(chart).toContainText(/(Inside|Above|Below) the next hour’s range/)
  await expect(chart.getByRole('button', { name: 'Ask about RELIANCE' })).toBeVisible()
  await expect(chart.getByRole('status', { name: 'Loading' })).toHaveCount(0)

  await page.context().clearCookies()
  await signIn(page)
  await expect(page.getByRole('region', { name: 'Chart' })).toContainText('No price history for this symbol yet.')
})

test('E-30 the ticket words every limit, blocks an order over one, and prices the round trip', async ({ page }) => {
  test.skip(!wide(page), 'the phone ticket is a sheet; the limits are the same component')
  await openCockpit(page)
  await expect(ticket(page)).toContainText(/A round trip costs ₹[\d,.]+ in charges; the price must move \d+\.\d\d% to break even\./)
  await ticket(page).getByRole('textbox', { name: 'Quantity' }).fill('2000')
  const limits = ticket(page).getByRole('list', { name: 'Risk limits' })
  await expect(limits.getByRole('listitem').filter({ hasText: 'Order value' })).toContainText(/Order value \d+\.\d% of capital, limit 10%Blocked/)
  await expect(ticket(page).getByRole('alert')).toContainText(/This order is \d+\.\d% of the account's capital; the limit is 10%\./)
  await expect(ticket(page).getByRole('button', { name: /^Buy 2,000 RELIANCE/ })).toBeDisabled()
})

test('E-30 a placed order shows its status through filled, and the dock lists the fill, its charges and the net', async ({ page }) => {
  test.skip(!wide(page), 'the phone places orders from the sheet; the status is the same component')
  await openCockpit(page)
  await ticket(page).getByRole('button', { name: /^Buy 1 RELIANCE/ }).click()
  const status = ticket(page).getByRole('status', { name: 'Order status' })
  await expect(status).toContainText(/Filled 1 at ₹[\d,.]+/)
  const dock = page.getByRole('region', { name: 'Dock' })
  await dock.getByRole('tab', { name: /Positions/ }).click()
  const positions = dock.getByRole('table', { name: 'Positions' })
  await expect(positions.getByRole('columnheader', { name: 'Charges' })).toBeVisible()
  await expect(positions.getByRole('row').nth(1)).toContainText('RELIANCE')
  await dock.getByRole('tab', { name: /Trades/ }).click()
  await expect(dock.getByRole('table', { name: 'Trades' }).getByRole('row')).toHaveCount(2)
  await expect(page.getByRole('complementary', { name: 'Trade' }).getByLabel('Today')).toContainText(/Charges₹\d+\.\d\d/)
})

test('E-30 Ask PolarBear streams real steps beside Polar, then writes the checked answer under its sources and keeps the board', async ({ page }) => {
  const errors = watchConsole(page)
  await openCockpit(page)
  await openAsk(page)
  await expect(drawer(page)).toContainText('Research engine ready')
  await drawer(page).getByRole('button', { name: 'How did RELIANCE do this year?' }).click()
  const ask = drawer(page).getByRole('button', { name: 'Ask', exact: true })
  await ask.click()
  await expect(log(page)).toContainText('Reading your question')
  await expect(log(page)).toContainText('Looking up daily prices for RELIANCE')
  await expect(drawer(page).getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  await expect(log(page).getByRole('listitem')).toHaveCount(5)
  await expect(log(page).locator('svg[data-state="found"]')).toHaveCount(1)
  await expect(log(page)).not.toContainText(/Spent|credits/)
  await expect(log(page).getByRole('listitem').filter({ hasText: 'Checking every figure against NSE data' })).toContainText('4 of 4 match')
  await expect(drawer(page).getByRole('article').getByRole('region', { name: 'Sources' })).toContainText('Symbol history')
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
  expect(errors).toEqual([])
})

test("E-30 core's failure ends the log as a failed step with the plain reason and Retry", async ({ page }) => {
  await openCockpit(page)
  await openAsk(page)
  await drawer(page).getByRole('textbox', { name: 'Your question' }).fill('How did TCS do this year?')
  await drawer(page).getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(log(page)).toContainText('Stopped')
  await expect(log(page).getByRole('listitem').filter({ hasText: 'Looking up daily prices for TCS' })).toContainText('failed')
  await expect(drawer(page).getByRole('alert')).toContainText('The research brain is busy with another request. Try again in a minute.')
  await expect(drawer(page).getByRole('button', { name: 'Retry' })).toBeVisible()
})

test('E-30 a sleeping research engine says so, wakes when asked, and its live line keeps counting', async ({ page }) => {
  await openCockpit(page, 'brain=asleep')
  await openAsk(page)
  await expect(drawer(page)).toContainText(/Waking, (about \d min|under a minute)/)
  await drawer(page).getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await drawer(page).getByRole('button', { name: 'Ask', exact: true }).click()
  const waking = log(page).getByRole('listitem').filter({ hasText: 'Waking the research engine' })
  await expect(waking).toContainText(/\d+ s so far/)
  await expect(waking).toContainText(/ready after \d+ s/, { timeout: 20_000 })
  await expect(drawer(page).getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
})

test("E-30 a free plan's first question thinks deeply once; then deep thinking is locked and opens a calm Pro sheet", async ({ page }) => {
  await openCockpit(page, 'plan=free')
  await openAsk(page)
  const deep = drawer(page).getByRole('switch', { name: /Deep thinking/ })
  await expect(deep).toHaveAttribute('aria-checked', 'true')
  await expect(drawer(page)).toContainText('Your first question thinks deeply, once. After that, deep thinking is part of Pro.')
  await drawer(page).getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  const asked = page.waitForRequest('/v0/ask')
  await drawer(page).getByRole('button', { name: 'Ask', exact: true }).click()
  expect((await asked).postDataJSON()).toEqual({ question: 'How did RELIANCE do this year?', thinking: true })
  await expect(drawer(page).getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  await expect(deep).toHaveAttribute('aria-checked', 'false')
  await deep.click()
  await expect(deep).toHaveAttribute('aria-checked', 'false')
  const sheet = page.getByRole('dialog', { name: 'Deep thinking is part of Pro.' })
  await expect(sheet).toContainText('Deep thinking: thinks deeper on harder questions.')
  await expect(sheet).toContainText('Best value')
  await expect(sheet.getByRole('link', { name: 'See Pro' })).toHaveAttribute('href', '/pricing')
})

test('E-30 a question that runs out of credits pauses with its progress saved and Resume', async ({ page }) => {
  await openCockpit(page, 'plan=free&credits=5')
  await openAsk(page)
  await drawer(page).getByRole('textbox', { name: 'Your question' }).fill('How did RELIANCE do this year?')
  await drawer(page).getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(drawer(page).getByRole('alert')).toContainText('Paused: you are out of credits. Your progress is saved for 24 hours.')
  await expect(drawer(page).getByRole('alert')).toContainText('Add credits, then press Resume to finish it.')
  await expect(drawer(page).getByRole('alert')).not.toContainText(/\d+ credits?/)
  await expect(log(page)).not.toContainText(/Spent|credits/)
  await expect(drawer(page).getByRole('link', { name: /Upgrade to Pro/ })).toBeVisible()
  await expect(drawer(page).getByRole('link', { name: 'Add credits' })).toBeVisible()
  await expect(drawer(page).getByRole('button', { name: 'Resume' })).toBeVisible()
})

test('E-30 the palette opens Ask PolarBear', async ({ page }) => {
  test.skip(!wide(page), 'keyboard first on a wide screen')
  await openCockpit(page)
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('Ask')
  await page.keyboard.press('Enter')
  await expect(drawer(page)).toBeVisible()
})

test('E-30 the market closed shows its last prices and when it opens', async ({ page }) => {
  await signIn(page, { query: 'market=closed' })
  await expect(pulse(page)).toContainText(/Closed · opens/)
  await expect(pulse(page).getByRole('link').filter({ hasText: 'NIFTY 50' })).not.toContainText('—')
})

test('E-31 right after onboarding, the cockpit coaches a first paper trade once', async ({ page }) => {
  test.skip(!wide(page), 'coach marks need the ticket beside the list')
  await page.goto('/v0/auth/dev?user=new&market=open')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Skip' }).click()
  await page.getByRole('button', { name: 'Open Trade check' }).click()
  await page.getByRole('button', { name: 'I accept' }).click()
  await page.getByRole('dialog', { name: 'Tour' }).getByRole('button', { name: 'Skip tour' }).click()
  await page.getByRole('link', { name: 'Cockpit', exact: true }).click()
  const coach = page.getByRole('dialog', { name: 'First paper trade' })
  await expect(coach.getByRole('heading')).toHaveText('Pick a stock')
  await coach.getByRole('button', { name: 'Next' }).click()
  await expect(coach.getByRole('heading')).toHaveText('Set the quantity')
  await coach.getByRole('button', { name: 'Next' }).click()
  await expect(coach.getByRole('heading')).toHaveText('Place your first paper trade')
  await coach.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await expect(pulse(page)).toBeVisible()
  await expect(coach).toHaveCount(0)
})

test('E-30 with reduced motion the log and Polar end still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openCockpit(page)
  await openAsk(page)
  await drawer(page).getByRole('button', { name: 'How did RELIANCE do this year?' }).click()
  await drawer(page).getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(drawer(page).getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && !(a instanceof CSSTransition)).length)
  expect(running).toBe(0)
})

test("E-30 the dock's Agents tab shows the agents' thinking live to whoever may watch them", async ({ page }) => {
  test.skip(!wide(page), 'a phone has no dock; the Agent page carries the mind there')
  const errors = watchConsole(page)
  await openCockpit(page)
  const dock = page.getByRole('region', { name: 'Dock' })
  await dock.getByRole('tab', { name: 'Agents' }).click()
  await expect(dock.getByRole('region', { name: 'Agent Mind' })).toBeVisible({ timeout: 15_000 })
  await expect(dock.getByRole('region', { name: 'Agent Mind' }).getByRole('button', { name: /^Morning plan: / })).toBeVisible({ timeout: 15_000 })
  await expect(dock.getByRole('link', { name: 'Open the full view' })).toHaveAttribute('href', '/predictions/in-action?view=mind')
  expect(errors).toEqual([])

  await page.context().clearCookies()
  await openCockpit(page, 'user=guest')
  await expect(page.getByRole('region', { name: 'Dock' }).getByRole('tab', { name: 'Positions' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Dock' }).getByRole('tab', { name: 'Agents' })).toHaveCount(0)
})
