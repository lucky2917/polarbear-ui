import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectTheme, signIn, visit, watchConsole } from './helpers.ts'

// The mock replays the Senior Trader's day (11 Nov 2026) in about 5 s from each sign-in's first read, for that session
// and for today; the page reads it every 3 s. The checks follow what the day's file holds, so a new day's file can take
// its place.
const DAY = readFileSync(new URL('../mock/fixtures/senior-events-2026-11-11.ndjson', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line) as { stage?: string; data?: { flow?: { from?: string; to?: string }; deviation?: string } })
const PRODUCTS: Record<string, string> = { p_edge: 'Morning Edge', p_research: 'Research Desk', p_strategy: 'Strategy Builder', p_tradecheck: 'Trade check', p_alerts: 'Alerts' }
const RECEIPTS_FROM = [...new Set(DAY.filter((l) => l.stage === 'receipt').flatMap((l) => [l.data?.flow?.from, l.data?.flow?.to]).flatMap((id) => (id && PRODUCTS[id] ? [PRODUCTS[id]] : [])))]
const TICKETS = DAY.some((l) => l.stage === 'ticket')
const DEVIATION = DAY.some((l) => l.stage === 'ticket' && l.data?.deviation)

const COMPLIANCE = "PolarBear's AI, paper trading. Not investment advice."
const map = (page: Page) => page.getByRole('region', { name: 'The Senior Trader at work' })
const parts = (page: Page) => map(page).getByRole('group', { name: 'Parts of the desk' }).getByRole('button')
const node = (page: Page, name: string) => map(page).getByRole('group', { name: 'Parts of the desk' }).getByRole('button', { name: new RegExp(`^${name}: `) })
const theme = async (page: Page) => ((await page.evaluate(() => document.documentElement.dataset.theme)) === 'light' ? 1 : 0)

test.beforeEach(async () => {
  test.setTimeout(60_000)
})

test("the Senior Trader's page draws its desk live from its own events", async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/live-trading')
  await expect(page.getByRole('heading', { name: 'Senior Trader', level: 1 })).toBeVisible()
  await expect(page.getByText(COMPLIANCE)).toBeVisible()
  await expect(parts(page)).toHaveCount(18)
  if (RECEIPTS_FROM.includes('Research Desk')) {
    await expect(node(page, 'Research Desk')).toHaveAccessibleName(/^Research Desk: [1-9]\d* flows?, last at \d\d:\d\d:\d\d$/, { timeout: 15_000 })
  }

  const tickets = page.getByRole('region', { name: 'Tickets' }).getByRole('article')
  if (TICKETS) {
    const told = tickets.filter({ hasText: 'Why' }).filter({ hasText: 'Wrong if' })
    await expect(told.first()).toBeVisible({ timeout: 15_000 })
    await expect(told.first()).toContainText(/on \d+ slots?/)
    for (const link of await tickets.locator('a[href^="#receipt-"]').all()) await expect(link).toHaveText(/ receipt$/)
  }
  if (DEVIATION) await expect(tickets.getByText('Deviation', { exact: true }).first()).toBeVisible({ timeout: 15_000 })

  const slots = page.getByRole('region', { name: 'Slots' }).getByRole('listitem')
  await expect(slots).toHaveCount(8)
  for (const slot of await slots.all()) await expect(slot).toContainText('Senior Trader')

  await expect(page.getByRole('region', { name: 'The plan' })).toContainText(/Core size|No plan (from the brain )?today/, { timeout: 15_000 })
  await expect(page.getByRole('region', { name: 'Desk wisdom' }).getByRole('listitem')).toHaveCount(10)
  await expect(page.locator('main'), 'moves in percent, never an exchange price').not.toContainText(/LTP|Last price/)
  await expectTheme(page, await theme(page))
  expect(errors).toEqual([])
})

test("each product's receipts show when its node is chosen, and choosing it again shows all", async ({ page }) => {
  test.skip(RECEIPTS_FROM.length === 0, "the day's file has no receipts")
  await signIn(page)
  await visit(page, '/live-trading')
  const receipts = page.getByRole('region', { name: 'Product receipts' }).locator('tbody tr')
  await expect(receipts.first()).toBeVisible({ timeout: 20_000 })
  for (const product of RECEIPTS_FROM) {
    const chosen = node(page, product)
    await expect(chosen).toHaveAccessibleName(new RegExp(`^${product}: [1-9]`), { timeout: 15_000 })
    await chosen.click()
    await expect(chosen).toHaveAttribute('aria-pressed', 'true')
    await expect(receipts.first()).toContainText(product)
    await expect(receipts.filter({ hasNotText: product })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Activity' }).getByRole('listitem').filter({ hasNotText: product })).toHaveCount(0)
    await chosen.click()
    await expect(chosen).toHaveAttribute('aria-pressed', 'false')
  }
})

test('before the first event, or with lines it does not know, the map stands and says when the trader starts', async ({ page }) => {
  const errors = watchConsole(page)
  await page.route('**/v0/agent/events?*', (route) =>
    route.fulfill({ json: { items: [{ t: Date.now(), id: 'x-1', stage: 'dream', data: { flow: { from: 'src_moon', to: 'trader' } } }], next: '9' } }),
  )
  await signIn(page)
  await visit(page, '/live-trading')
  await expect(parts(page)).toHaveCount(18)
  await expect(parts(page).first(), 'the boxes are read and tabbed column by column, top to bottom').toHaveAccessibleName('World cues: no flows yet')
  await expect(parts(page).nth(4)).toHaveAccessibleName('Pre-market desk: no flows yet')
  await expect(parts(page).nth(11)).toHaveAccessibleName('Alerts: no flows yet')
  await expect(page.getByText('The Senior Trader starts at 08:40 on trading days; its desk lights up here as it works.')).toBeVisible()
  await expect(node(page, 'Senior Trader')).toHaveAccessibleName('Senior Trader: no flows yet')
  await expect(page.getByText(COMPLIANCE)).toBeVisible()
  expect(errors).toEqual([])
})

test('a failed first read offers Retry, which brings the day in', async ({ page }) => {
  let fail = true
  await page.route('**/v0/agent/events?*', (route) => (fail ? route.fulfill({ status: 503, json: { code: 'engine_down', message: 'down' } }) : route.fallback()))
  await signIn(page)
  await visit(page, '/live-trading')
  await expect(page.getByRole('alert')).toContainText("Could not load the Senior Trader's events.")
  await expect(parts(page)).toHaveCount(18)
  fail = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(node(page, 'Senior Trader')).toHaveAccessibleName(/^Senior Trader: [1-9]/, { timeout: 15_000 })
})

test('a free plan sees the desk and what Pro shows, and is never sent its events or slots', async ({ page }) => {
  const errors = watchConsole(page)
  const asked: string[] = []
  page.on('request', (r) => /\/v0\/agent\/(days|events|accounts)/.test(r.url()) && asked.push(new URL(r.url()).pathname))
  await signIn(page, { guest: true })
  await visit(page, '/live-trading')
  await expect(parts(page)).toHaveCount(18)
  await expect(page.getByRole('region', { name: 'What Pro shows' })).toContainText('Watch the Senior Trader work live')
  await expect(page.getByText(COMPLIANCE)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Slots' })).toHaveCount(0)
  expect(asked).toEqual([])
  expect(errors).toEqual([])
})

test('with reduced motion a flow lights its edge instead of moving a dot', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signIn(page)
  await visit(page, '/live-trading')
  await expect(map(page).locator('[data-lit]').first()).toBeAttached({ timeout: 15_000 })
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0)
  await expectTheme(page, await theme(page))
})
