import { expect, test, type Page } from '@playwright/test'
import { expectTheme, signIn, visit, watchConsole } from './helpers.ts'

const inAction = (page: Page) => page.getByRole('region', { name: 'Predictions in action' })
const theme = async (page: Page) => ((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' ? 1 : 0)

test("the Morning Edge page shows each amount trading the morning's picks, and opens their journal", async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/predictions')
  const panel = inAction(page)
  await expect(panel).toContainText('on paper')
  const cards = panel.getByRole('listitem')
  await expect(cards).toHaveCount(8)
  await expect(cards.first()).toContainText('Morning Edge agent')
  await expect(cards.filter({ hasText: 'Senior Trader' }), "the Senior Trader's slots have their own page").toHaveCount(0)
  await expect(cards.first()).toContainText('Filled 17 of 24')
  await panel.getByRole('link', { name: "Open the agents' journal and Mind" }).click()
  await expect(page).toHaveURL('/predictions/in-action')
  await expect(page.getByRole('heading', { name: 'Predictions in action', level: 1 })).toBeVisible()
  await expectTheme(page, await theme(page))
  expect(errors).toEqual([])
})

test('a free plan sees what the panel holds for Pro, and is never sent the agents’ accounts', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => /\/v0\/agent\/(days|events|accounts)/.test(r.url()) && asked.push(new URL(r.url()).pathname))
  await signIn(page, { guest: true })
  await visit(page, '/predictions')
  await expect(inAction(page).getByRole('link', { name: /^Pro · .*: Watch each amount trade the picks live/ })).toBeVisible()
  await expect(inAction(page).getByRole('listitem')).toHaveCount(0)
  expect(asked).toEqual([])
})

test('Predictions in action shows the Morning Edge agents’ Mind with its 8 agents', async ({ page }) => {
  test.setTimeout(60_000)
  await signIn(page)
  await visit(page, '/predictions/in-action?view=mind')
  const mind = page.getByRole('region', { name: 'Agent Mind' })
  await mind.getByRole('radio', { name: 'All agents' }).check()
  await expect(mind.getByRole('button', { name: /^Agent: / })).toHaveCount(8, { timeout: 30_000 })
})

test('Home keeps the Morning Edge agents apart from the Senior Trader, each with its own day', async ({ page }) => {
  await signIn(page)
  const live = page.getByRole('region', { name: 'Live AI trading' })
  await expect(live).toContainText(/Today across 8 agents, after ₹[\d,]+\.\d{2} of charges\. 102 paper orders, 82 filled\./)
  await expect(live.getByRole('link', { name: 'Watch them live' })).toHaveAttribute('href', '/predictions/in-action')
  const senior = live.getByRole('region', { name: 'Senior Trader' })
  await expect(senior).toContainText(/^Senior Trader[▲▼] [+-]₹[\d,]+\.\d{2} today across its 8 slots, after ₹[\d,]+\.\d{2} of charges\./)
  await expect(senior.getByRole('link', { name: 'Watch the Senior Trader' })).toHaveAttribute('href', '/live-trading')
})

test('the menu names the Senior Trader and finds Predictions in action', async ({ page }) => {
  await signIn(page)
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: 'Senior Trader', exact: true }).click()
  await expect(page).toHaveURL('/live-trading')
  if ((page.viewportSize()?.width ?? 0) < 768) return
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('Predictions in action')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/predictions/in-action')
})
