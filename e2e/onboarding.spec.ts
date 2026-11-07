import { expect, test, type Page } from '@playwright/test'
import { disclaimer, visit, watchConsole } from './helpers.ts'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const question = (page: Page) => page.getByRole('heading', { level: 1 })
const tour = (page: Page) => page.getByRole('dialog', { name: 'Tour' })

async function newPerson(page: Page) {
  await page.goto('/signin')
  await page.getByRole('link', { name: 'Continue as a new user' }).click()
  await expect(question(page)).toHaveText('What do you trade?')
}

/** Answers the three steps: the first by click, the second skipped, the third by keyboard. */
async function answer(page: Page) {
  await page.getByRole('radio', { name: 'Intraday' }).click()
  await expect(question(page)).toHaveText('How much have you traded?')
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(question(page)).toHaveText('What do you want to see first?')
  await page.getByRole('radio', { name: 'Trade check' }).focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('Enter')
}

test('E-28 a new person answers onboarding, gets their credits, accepts the board and lands on the screen they chose', async ({ page }) => {
  const errors = watchConsole(page)
  await newPerson(page)
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await expect(nav(page)).toHaveCount(0)
  await expect(disclaimer(page)).toHaveCount(0)

  const saved = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/v0/me/profile'))
  await answer(page)
  expect((await saved).postDataJSON()).toEqual({ trades: 'intraday', experience: null, firstWant: 'trade_check', onboarded: true })
  await expect(question(page)).toHaveText('30 free credits are yours.')
  await expect(page.getByText('Questions, strategy drafts, backtests and Trade checks use credits, and your first Trade check is free. Your balance is always on screen.')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/usually|\d+ to \d+ credits|backtest \d/)

  await page.getByRole('button', { name: 'Open Trade check' }).click()
  await expect(disclaimer(page)).toBeVisible()
  await expect(nav(page)).toHaveCount(0)
  await disclaimer(page).getByRole('button', { name: 'I accept' }).click()
  await expect(page).toHaveURL('/trades')
  await expect(page.getByRole('heading', { name: 'Trade check' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Credits: 30\./ })).toBeVisible()
  expect(errors).toEqual([])
})

test('E-28b when the wallet cannot be read, onboarding promises no credits', async ({ page }) => {
  await page.route('**/v0/billing', (route) => route.fulfill({ status: 404, json: { code: 'not_found', message: 'no such route' } }))
  await newPerson(page)
  await answer(page)
  await expect(question(page)).toHaveText('You are all set.')
})

test('E-28 Back returns to the last question and keeps its answer', async ({ page }) => {
  await newPerson(page)
  await page.getByRole('radio', { name: 'Delivery' }).click()
  await expect(question(page)).toHaveText('How much have you traded?')
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(question(page)).toHaveText('What do you trade?')
  await expect(page.getByRole('radio', { name: 'Delivery' })).toBeChecked()
})

test('E-28 a save the engine refuses offers Try again', async ({ page }) => {
  await newPerson(page)
  await page.route('/v0/me/profile', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: { code: 'internal', message: 'x' } }) : route.fallback()), { times: 1 })
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Skip' }).click()
  await expect(question(page)).toHaveText('Could not save your answers.')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(question(page)).toHaveText('30 free credits are yours.')
  await page.getByRole('button', { name: 'Open Trade check' }).click()
  await expect(disclaimer(page)).toBeVisible()
})

test('E-28 someone already onboarded never sees it, and an unreadable profile lets the person through', async ({ page }) => {
  await page.goto('/v0/auth/dev')
  await expect(disclaimer(page)).toBeVisible()
  await expect(page.getByText('Step 1 of 3')).toHaveCount(0)
  await page.route('/v0/me/profile', (route) => route.fulfill({ status: 404, json: { code: 'not_found', message: 'x' } }))
  await page.goto('/v0/auth/dev?user=new')
  await expect(disclaimer(page)).toBeVisible()
})

test('E-29 the tour follows onboarding once, Esc ends it, and Help replays it', async ({ page }) => {
  await newPerson(page)
  await answer(page)
  await page.getByRole('button', { name: 'Open Trade check' }).click()
  await disclaimer(page).getByRole('button', { name: 'I accept' }).click()

  // The Help and layout stops are left out on a phone, where both are hidden.
  const stops = (page.viewportSize()?.width ?? 1440) < 768 ? 2 : 4
  await expect(tour(page)).toContainText(`1 of ${stops}`)
  await expect(tour(page).getByRole('heading')).toHaveText('Search anything')
  await tour(page).getByRole('button', { name: 'Next' }).click()
  await expect(tour(page).getByRole('heading')).toHaveText('Your credits')
  await page.keyboard.press('Escape')
  await expect(tour(page)).toHaveCount(0)

  await page.reload()
  await expect(nav(page)).toBeVisible()
  await expect(tour(page)).toHaveCount(0)
  if (stops === 4) {
    await page.getByRole('button', { name: 'Help' }).click()
    await page.getByRole('button', { name: 'Show the tour again' }).click()
    await expect(tour(page).getByRole('heading')).toHaveText('Search anything')
    await tour(page).getByRole('button', { name: 'Skip tour' }).click()
    await expect(tour(page)).toHaveCount(0)
  }
})

test('E-28 product news is unticked until the person ticks it, and ticking it sets the email choice', async ({ page }) => {
  await newPerson(page)
  await answer(page)
  const news = page.getByRole('checkbox', { name: 'Send me product news and new features' })
  await expect(news).not.toBeChecked()
  const saved = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/v0/me/email-prefs'))
  await news.check()
  expect((await saved).postDataJSON()).toEqual({ news: true })
  await expect(news).toBeChecked()
  await page.getByRole('button', { name: 'Open Trade check' }).click()
  await disclaimer(page).getByRole('button', { name: 'I accept' }).click()
  await visit(page, '/you')
  await expect(page.getByRole('switch', { name: 'Product news' })).toBeChecked()
})
