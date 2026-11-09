import { expect, test, type Page } from '@playwright/test'
import { expectTheme, signIn, visit, watchConsole } from './helpers.ts'

// The mock replays the Senior Trader's day (11 Nov 2026, 122 lines) one line every 60 ms from each sign-in's first
// read, for that session and for today; the page reads it every 3 s.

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
  await expect(node(page, 'Research Desk')).toHaveAccessibleName(/^Research Desk: [1-9]\d* flows?, last at \d\d:\d\d:\d\d$/, { timeout: 15_000 })

  const tickets = page.getByRole('region', { name: 'Tickets' }).getByRole('article')
  await expect(tickets.first()).toBeVisible({ timeout: 15_000 })
  await expect(tickets.first()).toContainText('Why')
  await expect(tickets.first()).toContainText('Wrong if')
  const veto = tickets.filter({ hasText: 'KISSHT' }).first()
  await expect(veto.getByRole('link', { name: 'Research Desk receipt' })).toHaveAttribute('href', '#receipt-sr-018')

  const slots = page.getByRole('region', { name: 'Slots' }).getByRole('listitem')
  await expect(slots).toHaveCount(8)
  for (const slot of await slots.all()) await expect(slot).toContainText('Senior Trader')

  await expect(page.getByRole('region', { name: 'The plan' })).toContainText('KISSHT', { timeout: 15_000 })
  await expect(page.getByRole('region', { name: 'Desk wisdom' }).getByRole('listitem')).toHaveCount(10)
  await expect(page.getByRole('region', { name: 'Tickets' })).toContainText('Against the hold line', { timeout: 15_000 })
  await expect(page.getByRole('region', { name: 'Product receipts' }).getByRole('row').filter({ hasText: 'Trade check' })).toHaveCount(1, { timeout: 15_000 })
  await expect(page.locator('main'), 'moves in percent, never an exchange price').not.toContainText(/LTP|Last price/)
  await expectTheme(page, await theme(page))
  expect(errors).toEqual([])
})

test('a node filters the feeds below to what passed through it, and again shows all', async ({ page }) => {
  await signIn(page)
  await visit(page, '/live-trading')
  const receipts = page.getByRole('region', { name: 'Product receipts' }).locator('tbody tr')
  await expect(receipts.filter({ hasText: 'Trade check' })).toHaveCount(1, { timeout: 20_000 })
  const research = node(page, 'Research Desk')
  await research.click()
  await expect(research).toHaveAttribute('aria-pressed', 'true')
  await expect(receipts).toHaveCount(2)
  await expect(receipts.filter({ hasNotText: 'Research Desk' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Activity' }).getByRole('listitem').filter({ hasNotText: 'Research Desk' })).toHaveCount(0)
  await research.click()
  await expect(research).toHaveAttribute('aria-pressed', 'false')
  await expect(receipts.filter({ hasText: 'Trade check' })).toHaveCount(1)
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
