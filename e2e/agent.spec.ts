import { expect, test, type Page } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { signIn, visit, watchConsole } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('a traded day shows the header, every order with its outcome, what was left out and the close', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/agent')
  await expect(page.getByText('Every agent trades the same Morning Edge long-short picks, sized to its own budget')).toBeVisible()

  const sessions = page.getByRole('navigation', { name: 'Sessions' }).getByRole('link')
  await expect(sessions).toHaveCount(2)
  await expect(sessions.first()).toContainText('30 Oct 2026')
  await expect(sessions.first()).toContainText('Traded, 24 orders')
  await expect(sessions.first().getByText('-₹1,383.41')).toHaveAttribute('data-sign', '-1')
  await expect(sessions.first()).toHaveAttribute('aria-current', 'true')
  await expect(sessions.nth(1)).toContainText('Skipped')

  const header = page.getByRole('region', { name: 'Session' })
  await expect(header).toContainText('Friday 30 Oct 2026')
  await expect(header).toContainText('Morning Edge agent')
  await expect(header).toContainText('Equity₹9,99,208.60')
  await expect(header).toContainText('Capital used₹9,99,208.60')
  await expect(header).toContainText('SizeFull')
  await expect(header).toContainText('edge-2026-10-21')
  await expect(header).toContainText('Gap check: ran at 09:06:15 on 488 stocks; dropped GALLANTT -2.9%, KRN -5.0%')

  const note = page.getByRole('region', { name: "The brain's note" })
  await expect(note).toContainText('World markets were mixed overnight and foreign investors sold over the past month.')
  await expect(note).toContainText('Watch for a broad selloff, which the 1.5% day loss stop would cut.')
  await expect(note).toContainText("Advisory only: the note cannot change the agent's plan.")

  const orders = page.getByRole('table', { name: 'Orders' })
  const cipla = orders.getByRole('row').filter({ hasText: 'CIPLA' })
  await expect(cipla.getByRole('cell')).toHaveText(['1', 'CIPLA', 'Buy', '36', '1,364.00', 'Pharma', '55.2%', '6.2%', 'filled', '-₹15.56', '₹15.56'])
  await expect(cipla.getByRole('cell').nth(9)).toHaveAttribute('data-sign', '-1')
  const refused = orders.getByRole('row').filter({ hasText: 'limit_blocked' })
  await expect(refused).toHaveCount(7)
  await expect(orders.getByRole('row').filter({ hasText: 'ONGC' }).getByRole('cell').nth(8)).toHaveText(MISSING)

  const leftOut = page.getByRole('region', { name: 'Left out' }).getByRole('listitem')
  await expect(leftOut).toHaveCount(26)
  await expect(leftOut.filter({ hasText: 'M&M' })).toContainText("beyond the account's position limit")

  await expect(page.getByRole('region', { name: 'Loss stop' })).toHaveCount(0)
  const close = page.getByRole('region', { name: 'Close' })
  await expect(close).toContainText('Equity₹9,98,616.59')
  await expect(close.getByText('-₹1,383.41')).toHaveAttribute('data-sign', '-1')
  await expect(close).toContainText('Charges₹921.55')
  expect(errors).toEqual([])
})

test('a skipped day shows why in a calm panel and no orders', async ({ page }) => {
  const errors = watchConsole(page)
  await page.route('/v0/agent/days/2026-10-29', async (route) => {
    const day = await (await route.fetch()).json()
    await route.fulfill({ json: { ...day, brainNoteSkipped: 'the brain was not reachable (URLError)' } })
  })
  await visit(page, '/agent')
  await page.getByRole('link', { name: /29 Oct 2026/ }).click()
  await expect(page).toHaveURL('/agent?session=2026-10-29')

  const skipped = page.getByRole('region', { name: 'Skipped' })
  await expect(skipped).toContainText('The agent did not trade this session')
  await expect(skipped).toContainText('the morning edge file was not ready before 09:14')
  await expect(skipped.getByRole('alert')).toHaveCount(0)
  const header = page.getByRole('region', { name: 'Session' })
  await expect(header).toContainText('Thursday 29 Oct 2026')
  await expect(header).toContainText(`Equity${MISSING}`)
  await expect(header).toContainText(`Gap check: ${MISSING}`)
  await expect(page.getByRole('table', { name: 'Orders' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Close' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: "The brain's note" })).toHaveCount(0)
  await expect(page.getByText('URLError')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a day core could not write cleanly says so and Retry recovers', async ({ page }) => {
  await page.route('/v0/agent/days/2026-10-30', (route) =>
    route.fulfill({ status: 503, json: { code: 'core_unavailable', message: "core's file could not be read" } }),
  )
  await visit(page, '/agent?session=2026-10-30')
  await expect(page.getByRole('alert')).toContainText("This session's journal could not be read.")
  await page.unroute('/v0/agent/days/2026-10-30')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('table', { name: 'Orders' })).toBeVisible()
})

const cards = (page: Page) => page.getByRole('region', { name: 'Agents' }).getByRole('listitem')
const card = (page: Page, name: string) => cards(page).filter({ has: page.getByText(name, { exact: true }) })
const budget = (page: Page) => page.getByRole('textbox', { name: "New agent's budget in rupees" })
const AGENTS_ROUTE = '/v0/agent/agents'

test('E-23 a card for every budget, with the latest P&L when there is one, and each card opens its own journal', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/agent')
  await expect(cards(page)).toHaveCount(8)
  const main = card(page, 'Morning Edge agent')
  await expect(main).toContainText('₹10,00,000')
  await expect(main.getByText('-₹1,383.41')).toHaveAttribute('data-sign', '-1')
  await expect(main).toContainText('Traded 30 Oct 2026')
  await expect(main.getByRole('link')).toHaveAttribute('aria-current', 'true')
  await expect(main.getByRole('button')).toHaveCount(0)
  await expect(card(page, 'Agent ₹2,50,000')).toContainText('₹2,50,000Not run yet')

  const asked = page.waitForRequest((r) => r.url().endsWith('/v0/agent/days?agent=inr-10000'))
  await card(page, 'Agent ₹10,000').getByRole('link').click()
  await asked
  await expect(page).toHaveURL('/agent?agent=inr-10000')
  await expect(card(page, 'Agent ₹10,000').getByRole('link')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toContainText('The agent has not run a session yet.')

  await main.getByRole('link').click()
  await expect(page).toHaveURL('/agent')
  await expect(page.getByRole('navigation', { name: 'Sessions' }).getByRole('link')).toHaveCount(2)
  expect(errors).toEqual([])
})

test("E-23 another agent's sessions and days are asked for with its id", async ({ page }) => {
  await page.route('/v0/agent/days?agent=inr-25000', (route) =>
    route.fulfill({ json: { items: [{ session: '2026-10-30', orders: 3, dayPnl: 1_234 }], next: null } }),
  )
  await page.route('/v0/agent/days/2026-10-30?agent=inr-25000', (route) =>
    route.fulfill({ json: { session: '2026-10-30', account: 'Agent ₹25,000', close: { equity: 2_501_234, dayPnl: 1_234, chargesToday: 410 } } }),
  )
  await visit(page, '/agent?agent=inr-25000')
  await expect(card(page, 'Agent ₹25,000').getByText('+₹12.34')).toHaveAttribute('data-sign', '1')
  const session = page.getByRole('navigation', { name: 'Sessions' }).getByRole('link')
  await expect(session).toHaveAttribute('href', '/agent?agent=inr-25000&session=2026-10-30')
  await expect(page.getByRole('region', { name: 'Session' })).toContainText('Agent ₹25,000')
  await expect(page.getByRole('region', { name: 'Close' })).toContainText('Equity₹25,012.34')
})

test('E-23 adding an agent checks the budget as typed and sends the whole list', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/agent')
  await budget(page).fill('2500')
  await expect(budget(page)).toHaveValue('2,500')
  await page.getByRole('button', { name: 'Add an agent' }).click()
  await expect(page.getByRole('alert')).toHaveText('Enter a budget from ₹5,000 to ₹1 crore.')
  await expect(budget(page)).toHaveAttribute('aria-invalid', 'true')
  await budget(page).fill('25000')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button', { name: 'Add an agent' }).click()
  await expect(page.getByRole('alert')).toHaveText('An agent already trades ₹25,000.')

  await budget(page).fill('3500000')
  await expect(budget(page)).toHaveValue('35,00,000')
  const sent = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(AGENTS_ROUTE))
  await page.getByRole('button', { name: 'Add an agent' }).click()
  const { items } = (await sent).postDataJSON()
  expect(items).toHaveLength(9)
  expect(items.at(-1)).toEqual({ id: 'inr-3500000', name: 'Agent ₹35,00,000', capital: 350_000_000 })
  await expect(cards(page)).toHaveCount(9)
  await expect(card(page, 'Agent ₹35,00,000')).toContainText('₹35,00,000')
  await expect(budget(page)).toHaveValue('')
  expect(errors).toEqual([])
})

test("E-23 removing an agent sends the list without it, and the engine's refusal shows its message", async ({ page }) => {
  await page.route(AGENTS_ROUTE, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 400, json: { code: 'bad_request', message: 'an agent capital must be ₹5,000 to ₹1,00,00,000' } })
      : route.fallback(),
  )
  await visit(page, '/agent?agent=inr-15000')
  await card(page, 'Agent ₹15,000').getByRole('button', { name: 'Remove Agent ₹15,000' }).click()
  await expect(page.getByRole('alert')).toHaveText('an agent capital must be ₹5,000 to ₹1,00,00,000')
  await expect(cards(page)).toHaveCount(8)

  await page.unroute(AGENTS_ROUTE)
  const sent = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(AGENTS_ROUTE))
  await card(page, 'Agent ₹15,000').getByRole('button', { name: 'Remove Agent ₹15,000' }).click()
  expect((await sent).postDataJSON().items.map((a: { id: string }) => a.id)).not.toContain('inr-15000')
  await expect(cards(page)).toHaveCount(7)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page, 'the removed agent was open, so the main agent opens').toHaveURL('/agent')
})

test('E-26 someone who does not own the agent sees a calm coming soon panel and nothing of its trading', async ({ page }) => {
  const errors = watchConsole(page)
  const journal: string[] = []
  page.on('request', (r) => r.url().includes('/v0/agent/days') && journal.push(r.url()))
  await signIn(page, { guest: true })
  await page.getByRole('link', { name: 'Agent, coming soon' }).click()
  await expect(page).toHaveURL('/agent')
  await expect(page.getByRole('heading', { name: 'AI trading agent', level: 1 })).toBeVisible()
  await expect(page.locator('main')).toHaveText('AI trading agentThe agent is being tested on paper money and opens once it has a verified track record.')
  await expect(page.getByRole('region', { name: 'Agents' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toHaveCount(0)
  await visit(page, '/agent?agent=inr-25000&session=2026-10-30')
  await expect(page.getByRole('heading', { name: 'AI trading agent' })).toBeVisible()
  expect(journal, 'no journal is asked for').toEqual([])
  expect(errors).toEqual([])
})

test('E-26 the owner sees the full agent page and no coming soon panel, and the nav says soon to everyone', async ({ page }) => {
  await visit(page, '/agent')
  await expect(page.getByRole('heading', { name: 'Agent', exact: true, level: 1 })).toBeVisible()
  await expect(cards(page)).toHaveCount(8)
  await expect(page.getByRole('heading', { name: 'AI trading agent' })).toHaveCount(0)
  const nav = page.getByRole('link', { name: 'Agent, coming soon' })
  await expect(nav).toHaveAttribute('aria-current', 'page')
  await expect(nav).toHaveText(/soon/i)
})

test('E-23 an owner refused by the engine anyway sees its message', async ({ page }) => {
  await page.route(AGENTS_ROUTE, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 403, json: { code: 'forbidden', message: 'Only the owner can change the agents.' } })
      : route.fallback(),
  )
  await visit(page, '/agent')
  await card(page, 'Agent ₹50,000').getByRole('button', { name: 'Remove Agent ₹50,000' }).click()
  await expect(page.getByRole('alert')).toHaveText('Only the owner can change the agents.')
  await expect(cards(page)).toHaveCount(8)
})

test('E-23 twelve agents is the most, and a list that fails to load offers Retry', async ({ page }) => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ id: `inr-${(i + 1) * 10_000}`, name: `Agent ${i + 1}`, capital: (i + 1) * 1_000_000 }))
  await page.route(AGENTS_ROUTE, (route) => route.fulfill({ status: 500, json: { code: 'internal', message: 'x' } }))
  await visit(page, '/agent')
  await expect(page.getByRole('alert')).toContainText('Could not load the agents.')
  await expect(page.getByRole('heading', { name: 'AI trading agent' }), 'until the list says who owns the agent, neither view shows').toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toHaveCount(0)
  await page.unroute(AGENTS_ROUTE)
  await page.route(AGENTS_ROUTE, (route) => route.fulfill({ json: { items: twelve, editable: true } }))
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(cards(page)).toHaveCount(12)
  await budget(page).fill('7000')
  await page.getByRole('button', { name: 'Add an agent' }).click()
  await expect(page.getByRole('alert')).toHaveText('You can run at most 12 agents. Remove one to add another.')
})
