import { expect, test, type Page } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { expectTheme, signIn, visit, watchConsole } from './helpers.ts'

// The mock replays a real session (30 Oct 2026, 8 agents, 231 lines) one line every 60 ms from each sign-in's first
// read, for that session and for today.

test.beforeEach(async ({ page }) => {
  // The whole replay takes about 17 s from the first read.
  test.setTimeout(60_000)
  await signIn(page)
})

const mind = (page: Page) => page.getByRole('region', { name: 'Agent Mind' })
const agents = (page: Page) => mind(page).getByRole('button', { name: /^Agent: / })
const showAll = (page: Page) => mind(page).getByRole('radio', { name: 'All agents' }).check()

test('E-33 the Mind view grows the tree live from the agents’ steps', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/predictions/in-action')
  await page.getByRole('radio', { name: 'Mind' }).click()
  await expect(page).toHaveURL(/view=mind/)
  await expect(page.getByRole('radio', { name: 'Mind' })).toBeChecked()
  await expect(mind(page).getByRole('button', { name: /^Morning plan: Morning plan for 30 Oct 2026/ })).toBeVisible()
  await showAll(page)
  await expect(agents(page).first()).toBeVisible()
  const early = await agents(page).count()
  expect(early).toBeLessThan(8)
  await expect(agents(page)).toHaveCount(8, { timeout: 30_000 })
  await expect(mind(page).getByRole('button', { name: /^Seal: / })).toHaveCount(8, { timeout: 15_000 })
  await expect(mind(page).getByRole('button', { name: /^Morning plan: .*done\. 8 of 8 agents traded/ })).toBeVisible()
  await expect(mind(page).getByRole('list', { name: 'How the data was turned into orders' }).getByRole('listitem')).toHaveText([
    '500 ranked', '50 picks', '8 agents', '149 orders', '0 sent, 149 refused',
  ])
  await expect(mind(page).getByRole('button', { name: /^Morning Edge picks: .*done/ })).toContainText('500 ranked → 50 picks')
  await expect(mind(page).getByRole('status')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('E-33 a node opens its real data, by pointer or keyboard', async ({ page }) => {
  await visit(page, '/predictions/in-action?view=mind')
  const basket = mind(page).getByRole('button', { name: /^Basket: Built its basket/ }).first()
  // Focus pans the tree to the node; on a phone the page's sticky bars cover a node until the person scrolls to it.
  await basket.focus({ timeout: 15_000 })
  if (page.viewportSize()!.width > 767) await basket.click()
  else await page.keyboard.press('Enter')
  const panel = page.getByRole('complementary', { name: 'Basket details' })
  await expect(panel).toContainText('12 to buy and 12 to sell short for Rs 1,000,000; 26 picks left out')
  await expect(panel.getByRole('table', { name: 'Basket orders' }).getByRole('row').filter({ hasText: 'CIPLA' }).getByRole('cell')).toHaveText(['CIPLA', 'Buy', '36', '1,364.00'])
  await expect(panel.getByRole('table', { name: 'Basket orders' }).getByRole('row')).toHaveCount(25)
  await expect(panel).toContainText("beyond the account's position limit (26)")
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(basket).toBeFocused()

  await mind(page).getByRole('button', { name: /^Morning Edge picks: / }).focus()
  await page.keyboard.press('Enter')
  const edge = page.getByRole('complementary', { name: 'Morning Edge picks details' })
  await expect(edge).toContainText('edge-2026-10-21')
  await expect(edge.getByRole('region', { name: 'Likely leaders (25)' }).getByRole('listitem')).toHaveCount(25)
  await expect(edge.getByRole('region', { name: 'Dropped by the gap check' })).toContainText('GALLANTTpre-open gap -2.95%')
  await expect(edge.getByRole('region', { name: 'Dropped by the gap check' })).toContainText('KRNpre-open gap -4.99%')

  await mind(page).getByRole('button', { name: /^Sizing: / }).first().focus()
  await page.keyboard.press('Enter')
  const sizing = page.getByRole('complementary', { name: 'Sizing details' })
  await expect(sizing).toContainText('Equity₹10,00,000')
  await expect(sizing).toContainText('Peak₹10,00,000')
  await expect(sizing).toContainText('SizeFull')
  await sizing.getByRole('button', { name: 'Close details' }).click()
  await expect(sizing).toHaveCount(0)
})

test('E-33 one agent at a time, its orders as leaves with their rank, chance and status', async ({ page }) => {
  await visit(page, '/predictions/in-action?view=mind')
  await mind(page).getByRole('radio', { name: 'Agent ₹10,000' }).check({ timeout: 15_000 })
  await expect(agents(page)).toHaveCount(1)
  await expect(agents(page)).toHaveAccessibleName(/^Agent: Agent ₹10,000/)
  const leaves = mind(page).getByRole('button', { name: /^Order: / })
  await expect(leaves).toHaveCount(7, { timeout: 15_000 })
  await expect(leaves.first()).toHaveAccessibleName('Order: Buy 2 ONGC. failed. the engine refused it')
  await expect(mind(page).getByText('7 orders for ₹10,000').first()).toBeVisible()
  await expect(mind(page).getByRole('list', { name: 'How the data was turned into orders' }).getByRole('listitem')).toHaveText([
    '500 ranked', '50 picks', '7 orders for ₹10,000', '0 sent, 7 refused',
  ])

  // Once the session's last line lands nothing moves the view under the pointer.
  await expect(mind(page).getByRole('button', { name: /^Morning plan: .*done/ })).toBeVisible({ timeout: 20_000 })
  await mind(page).getByRole('button', { name: /^Orders: Placing its orders/ }).click()
  const orders = page.getByRole('complementary', { name: 'Orders details' }).getByRole('table', { name: 'Orders placed' })
  await expect(orders.getByRole('row').filter({ hasText: 'VEDPOWER' }).getByRole('cell')).toHaveText(['VEDPOWER', 'Sell short', '13', MISSING, MISSING, 'the engine refused it'])

  await mind(page).getByRole('radio', { name: 'All agents' }).check()
  await expect(leaves).toHaveCount(0)
  await expect(agents(page).nth(1)).toBeVisible()
})

test('E-33 the agent node focuses its agent from its panel', async ({ page }) => {
  await visit(page, '/predictions/in-action?view=mind')
  await showAll(page)
  await agents(page).first().click({ timeout: 15_000 })
  const panel = page.getByRole('complementary', { name: 'Agent details' })
  await expect(panel).toContainText('Budget₹10,00,000')
  await panel.getByRole('button', { name: 'Focus this agent' }).click()
  await expect(mind(page).getByRole('radio', { name: 'Morning Edge agent' })).toBeChecked()
  await expect(mind(page).getByRole('button', { name: /^Order: / })).not.toHaveCount(0)
})

test('E-33 before the agents start, the Mind says when they will', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T08:00:00+05:30'))
  await visit(page, '/predictions/in-action?view=mind')
  await expect(page.getByText('The agents start at 09:03; their thinking appears here live.')).toBeVisible()
  await expect(mind(page)).toHaveCount(0)
  await visit(page, '/predictions/in-action?view=mind&session=2026-10-29')
  await expect(page.getByText('The agents wrote no thinking for this session.')).toBeVisible()
})

test('E-33 a failed first read offers Retry, and a later failure keeps the tree and says it is behind', async ({ page }) => {
  let fail = true
  await page.route('**/v0/agent/events?*', (route) => (fail ? route.fulfill({ status: 503, json: { code: 'engine_down', message: 'down' } }) : route.fallback()))
  await visit(page, '/predictions/in-action?view=mind')
  await expect(page.getByRole('alert')).toContainText("Could not load the agents' thinking.")
  fail = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(mind(page).getByRole('button', { name: /^Morning plan: / })).toBeVisible()
  fail = true
  await expect(mind(page).getByRole('status')).toContainText(/Not updated since \d\d:\d\d:\d\d; trying again every 3 s\./, { timeout: 10_000 })
  await expect(mind(page).getByRole('button', { name: /^Morning plan: / })).toBeVisible()
})

test('E-33 with reduced motion the tree is calm and still, in either theme’s tokens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/predictions/in-action?view=mind')
  await showAll(page)
  await expect(agents(page)).toHaveCount(8, { timeout: 30_000 })
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  expect(moving).toBe(0)
  const theme = (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' ? 1 : 0
  await expectTheme(page, theme)
})

test('E-33 when the agents are public, a guest watches their thinking too', async ({ page, context }) => {
  await context.clearCookies()
  await page.goto('/v0/auth/dev?guest=1&public=1')
  await page.getByRole('dialog', { name: 'Before you continue' }).getByRole('button', { name: 'I accept' }).click()
  await visit(page, '/predictions/in-action?view=mind')
  await expect(page.getByText("Watching PolarBear's paper agents live")).toBeVisible()
  await expect(mind(page).getByRole('button', { name: /^Morning plan: / })).toBeVisible()
})
