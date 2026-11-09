import { expect, test, type Page } from '@playwright/test'
import { signIn, watchConsole } from './helpers.ts'

const picks = (page: Page) => page.getByRole('region', { name: "Today's picks" })
const agents = (page: Page) => page.getByRole('region', { name: 'Live AI trading' })
const credits = (page: Page) => page.getByRole('region', { name: 'Your credits' })

test("Home shows a Pro member the day: the session's picks, the agents' day after charges and how long the credits last", async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page, { query: 'market=open' })
  const hero = page.locator('main header').first()
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText("Today's Morning Edge")
  await expect(hero.locator('[data-move]').first()).toHaveText(/^[▲▼] [+-]\d+\.\d bps$/)
  await expect(hero).toContainText('a trade so far today, after 10.63 bps of charges')
  for (const list of ['Likely leaders', 'Likely laggards']) await expect(picks(page).getByRole('list', { name: list }).getByRole('listitem')).toHaveCount(5)
  await expect(picks(page).getByRole('list', { name: 'Likely leaders' }).locator('[data-move]').first(), "a pick's move since the open").toHaveText(/^([▲▼] [+-]\d+\.\d{2}%|0\.00%|\u2014)$/)
  await expect(picks(page).getByRole('link', { name: 'See all 50 picks' })).toHaveAttribute('href', '/predictions')
  await expect(picks(page).getByRole('link', { name: /^Pro · / })).toHaveCount(0)

  await expect(agents(page)).toContainText(/[▲▼] [+-]₹[\d,]+\.\d{2}Today across 8 agents, after ₹[\d,]+\.\d{2} of charges\. 102 paper orders, 82 filled\./)
  await expect(agents(page).getByRole('link', { name: 'Watch them live' })).toHaveAttribute('href', '/predictions/in-action')

  await expect(credits(page)).toContainText('1,002 credits')
  await expect(credits(page)).toContainText(/Your credits last until about \d{2} \w{3} \d{4} at your pace\./)
  await expect(page.locator('main'), 'no service shows what it costs (D-69)').not.toContainText(/usually|\d+ to \d+ credits/)
  await credits(page).getByRole('button', { name: 'Open your wallet' }).click()
  await expect(page.getByRole('dialog', { name: 'Your wallet' })).toBeVisible()
  expect(errors).toEqual([])
})

test('Home shows a free plan its top 5 a side with what Pro adds, the agents counted and the free credits', async ({ page }) => {
  const errors = watchConsole(page)
  const live: string[] = []
  page.on('request', (r) => r.url().includes('/v0/edge/live') && live.push(r.url()))
  await signIn(page, { query: 'user=guest&market=open' })
  const hero = page.locator('main header').first()
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText("Today's picks are in.")
  await expect(hero).toContainText('50picks from 500 stocks: 25 likely leaders and 25 likely laggards.')
  for (const list of ['Likely leaders', 'Likely laggards']) await expect(picks(page).getByRole('list', { name: list }).getByRole('listitem')).toHaveCount(5)
  await expect(picks(page)).toContainText('40 more picks today, with their chances')
  await expect(picks(page).getByRole('link', { name: 'Pro · ₹899 a month: 40 more picks today, with their chances' })).toHaveAttribute('href', '/pricing')

  await expect(agents(page)).toContainText('Our 8 AI agents trade the Morning Edge picks on paper money every trading day.')
  await expect(agents(page).getByRole('link', { name: /^Pro · ₹899 a month: Watch them trade live/ })).toBeVisible()
  await expect(agents(page), 'no stock or figure of the day').not.toContainText(/CIPLA|₹[\d,]+\.\d{2}/)

  await expect(credits(page)).toContainText('30 credits')
  await expect(credits(page)).toContainText('Free plan')
  await expect(credits(page).getByRole('link', { name: 'See Pro' })).toHaveAttribute('href', '/pricing')
  expect(live, 'a plan without the live score is never asked for it').toEqual([])
  expect(errors, 'nothing the plan would refuse is asked for').toEqual([])
})

test("a session's official score, once there is one, is Home's headline number", async ({ page }) => {
  await page.route('**/v0/edge', (route) => route.continue({ url: `${route.request().url()}?session=2026-10-28` }))
  await signIn(page)
  const hero = page.locator('main header').first()
  await expect(hero.getByRole('heading', { level: 1 })).toHaveText("Wednesday's Morning Edge")
  await expect(hero.locator('[data-move]')).toHaveText(/^[▲▼] [+-]\d+\.\d bps$/)
  await expect(hero).toContainText('a trade on Wednesday, after 10.63 bps of charges')
})
