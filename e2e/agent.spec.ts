import { expect, test, type Page } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { istToday } from '../src/predictions/describe.ts'
import { signIn, visit, watchConsole } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('a traded day shows the header, every order with its outcome, what was left out and the close', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/predictions/in-action')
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
  await expect(header).not.toContainText('edge-2026-10-21')
  await expect(header).toContainText('Gap check: ran at 09:06:15 on 488 stocks; dropped GALLANTT -2.9%, KRN -5.0%')

  const note = page.getByRole('region', { name: "The brain's note" })
  await expect(note).toContainText('World markets were mixed overnight and foreign investors sold over the past month.')
  await expect(note).toContainText('Watch for a broad selloff, which the 1.5% day loss stop would cut.')
  await expect(note).toContainText("Advisory only: the note cannot change the agent's plan.")

  const orders = page.getByRole('table', { name: 'Orders' })
  const cipla = orders.getByRole('row').filter({ hasText: 'CIPLA' })
  await expect(cipla.getByRole('cell')).toHaveText(['1', 'CIPLA', 'Buy', '36', '1,364.00', 'Pharma', '55.2%', '6.2%', 'filled', '-₹15.56', '₹15.56'])
  await expect(cipla.getByRole('cell').nth(9)).toHaveAttribute('data-sign', '-1')
  const refused = orders.getByRole('row').filter({ hasText: "Refused: order value is over the profile's limit" })
  await expect(refused).toHaveCount(7)
  await expect(refused.first().getByRole('cell')).toHaveAttribute('title', 'limit_blocked')
  await expect(orders, "the engine's raw reply is never shown").not.toContainText(/POST \/orders|http 422|limit_blocked/)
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
  await visit(page, '/predictions/in-action')
  await page.getByRole('link', { name: /29 Oct 2026/ }).click()
  await expect(page).toHaveURL('/predictions/in-action?session=2026-10-29')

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
  await visit(page, '/predictions/in-action?session=2026-10-30')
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
  await visit(page, '/predictions/in-action')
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
  await expect(page).toHaveURL('/predictions/in-action?agent=inr-10000')
  await expect(card(page, 'Agent ₹10,000').getByRole('link')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toContainText('The agent has not run a session yet.')

  await main.getByRole('link').click()
  await expect(page).toHaveURL('/predictions/in-action')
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
  await visit(page, '/predictions/in-action?agent=inr-25000')
  await expect(card(page, 'Agent ₹25,000').getByText('+₹12.34')).toHaveAttribute('data-sign', '1')
  const session = page.getByRole('navigation', { name: 'Sessions' }).getByRole('link')
  await expect(session).toHaveAttribute('href', '/predictions/in-action?agent=inr-25000&session=2026-10-30')
  await expect(page.getByRole('region', { name: 'Session' })).toContainText('Agent ₹25,000')
  await expect(page.getByRole('region', { name: 'Close' })).toContainText('Equity₹25,012.34')
})

test('E-23 adding an agent checks the budget as typed and sends the whole list', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/predictions/in-action')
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
  expect(items, "the Senior Trader's slots stay in the list though this page does not show them").toHaveLength(17)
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
  await visit(page, '/predictions/in-action?agent=inr-15000')
  await card(page, 'Agent ₹15,000').getByRole('button', { name: 'Remove Agent ₹15,000' }).click()
  await expect(page.getByRole('alert')).toHaveText('an agent capital must be ₹5,000 to ₹1,00,00,000')
  await expect(cards(page)).toHaveCount(8)

  await page.unroute(AGENTS_ROUTE)
  const sent = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith(AGENTS_ROUTE))
  await card(page, 'Agent ₹15,000').getByRole('button', { name: 'Remove Agent ₹15,000' }).click()
  expect((await sent).postDataJSON().items.map((a: { id: string }) => a.id)).not.toContain('inr-15000')
  await expect(cards(page)).toHaveCount(7)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page, 'the removed agent was open, so the main agent opens').toHaveURL('/predictions/in-action')
})

test('E-26 a free plan sees what Live AI trading holds, counted, with no stock named, and the way to Pro', async ({ page }) => {
  const errors = watchConsole(page)
  const asked: string[] = []
  page.on('request', (r) => /\/v0\/agent\/(days|events|accounts)/.test(r.url()) && asked.push(new URL(r.url()).pathname))
  await signIn(page, { guest: true })
  await visit(page, '/predictions/in-action')
  await expect(page.getByRole('heading', { name: 'Predictions in action', level: 1 })).toBeVisible()
  const hero = page.locator('main header').first()
  await expect(hero).toContainText('Paper trading')
  await expect(hero, 'the engine counts both strategies together, so no count is shown').not.toContainText(/paper orders placed today/)
  const lock = page.getByRole('region', { name: 'What Pro shows' })
  await expect(lock).toContainText('Watch our agents trade live')
  await expect(lock.getByRole('listitem')).toHaveCount(4)
  await expect(lock.getByRole('link', { name: 'Pro · ₹899 a month: Watch our agents trade live' })).toHaveAttribute('href', '/pricing')
  await expect(page.locator('main'), 'no stock is named').not.toContainText(/CIPLA|WSTCSTPAPR|HINDALCO|SKYGOLD/)
  await expect(page.getByRole('region', { name: 'Agents' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toHaveCount(0)
  await visit(page, '/agent?agent=inr-25000&session=2026-10-30')
  await expect(page, 'an old link opens the page by its new name').toHaveURL('/predictions/in-action?agent=inr-25000&session=2026-10-30')
  await expect(page.getByRole('region', { name: 'What Pro shows' })).toBeVisible()
  expect([...new Set(asked)], 'only the counts are asked for, never a journal or the thinking').toEqual(['/v0/agent/accounts'])
  // The counts arrive as the engine's 403 plan_required (D-63); the browser logs that response and nothing else is wrong.
  expect(errors.filter((e) => !e.includes('status of 403'))).toEqual([])
})

test('E-26 the owner and a Pro plan watch the agents live, the day after charges in the hero', async ({ page }) => {
  await visit(page, '/predictions/in-action')
  await expect(page.getByRole('heading', { name: 'Predictions in action', exact: true, level: 1 })).toBeVisible()
  await expect(cards(page)).toHaveCount(8)
  await expect(page.locator('main header').first()).toContainText(/[▲▼] [+-]₹[\d,]+\.\d{2}today across 8 agents, after ₹[\d,]+\.\d{2} of charges: 102 paper orders, 82 filled\./)
  await expect(page.getByRole('region', { name: 'What Pro shows' })).toHaveCount(0)
  await visit(page, '/agent?view=mind')
  await expect(page).toHaveURL('/predictions/in-action?view=mind')
  await visit(page, '/live-trading?agent=inr-25000')
  await expect(page, "a link to one agent on the old address opens the agents' page").toHaveURL('/predictions/in-action?agent=inr-25000')
  await visit(page, '/agent')
  await expect(page).toHaveURL('/live-trading')

  await page.context().clearCookies()
  await signIn(page, { query: 'user=guest&plan=pro' })
  await visit(page, '/predictions/in-action')
  await expect(page.getByText("Watching PolarBear's paper agents live")).toBeVisible()
  await expect(cards(page)).toHaveCount(8)
  await expect(budget(page)).toHaveCount(0)
})

test('E-23 an owner refused by the engine anyway sees its message', async ({ page }) => {
  await page.route(AGENTS_ROUTE, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 403, json: { code: 'forbidden', message: 'Only the owner can change the agents.' } })
      : route.fallback(),
  )
  await visit(page, '/predictions/in-action')
  await card(page, 'Agent ₹50,000').getByRole('button', { name: 'Remove Agent ₹50,000' }).click()
  await expect(page.getByRole('alert')).toHaveText('Only the owner can change the agents.')
  await expect(cards(page)).toHaveCount(8)
})

test("E-23 the engine's 24 agents is the most, and a list that fails to load offers Retry", async ({ page }) => {
  const full = Array.from({ length: 24 }, (_, i) => ({ id: `inr-${(i + 1) * 10_000}`, name: `Agent ${i + 1}`, capital: (i + 1) * 1_000_000 }))
  await page.route(AGENTS_ROUTE, (route) => route.fulfill({ status: 500, json: { code: 'internal', message: 'x' } }))
  await visit(page, '/predictions/in-action')
  await expect(page.getByRole('alert')).toContainText('Could not load the agents.')
  await expect(page.getByRole('region', { name: 'What Pro shows' }), 'until the list says who may watch, neither view shows').toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toHaveCount(0)
  await page.unroute(AGENTS_ROUTE)
  await page.route(AGENTS_ROUTE, (route) => route.fulfill({ json: { items: full, editable: true, public: true } }))
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(cards(page)).toHaveCount(24)
  await budget(page).fill('7000')
  await page.getByRole('button', { name: 'Add an agent' }).click()
  await expect(page.getByRole('alert')).toHaveText('You can run at most 24 agents. Remove one to add another.')
})

const ACCOUNTS_ROUTE = '/v0/agent/accounts'
const positionsTable = (page: Page) => page.getByRole('table', { name: 'Open positions' })
const firstPosition = (page: Page) => positionsTable(page).locator('tbody tr').first().getByRole('cell')

test("E-30 the owner's board shows every budget's day live, with its state", async ({ page }) => {
  const errors = watchConsole(page)
  // The state depends on the hour (Trading before 15:15, Squaring off after), so the board is read as of mid-session.
  await page.route(`**${ACCOUNTS_ROUTE}*`, async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), asOfT: Date.parse('2026-11-02T11:00:00+05:30') } })
  })
  await visit(page, '/predictions/in-action')
  const main = card(page, 'Morning Edge agent')
  await expect(main).toContainText(/[+-]₹[\d,]+\.\d{2}[+-]?\d+\.\d{2}%/)
  await expect(main).toContainText(/Charges ₹[\d,]+\.\d{2}/)
  await expect(main).toContainText('Open 17')
  await expect(main).toContainText('Filled 17 of 24')
  await expect(main).toContainText('Trading')
  const idle = card(page, 'Agent ₹5,00,000')
  await expect(idle).toContainText('₹0.000.00%')
  await expect(idle).toContainText('Filled 0 of 0')
  await expect(idle).toContainText('Not traded yet today')
  await expect(positionsTable(page).locator('tbody tr')).toHaveCount(17)
  await expect(page.getByRole('region', { name: 'Fills today' })).toContainText('No fills yet today.')
  expect(errors).toEqual([])
})

test('E-30 the board refreshes every 15 s and draws each day as a sparkline', async ({ page }) => {
  await page.clock.install()
  const first = page.waitForResponse((r) => r.url().endsWith(ACCOUNTS_ROUTE))
  await visit(page, '/predictions/in-action')
  await first
  const main = card(page, 'Morning Edge agent')
  await expect(main).toContainText('Filled 17 of 24')
  await expect(main.locator('polyline')).toHaveCount(0)
  const before = await main.textContent()
  const second = page.waitForResponse((r) => r.url().endsWith(ACCOUNTS_ROUTE))
  await page.clock.fastForward(15_000)
  await second
  await expect.poll(() => main.textContent()).not.toBe(before)
  await expect(main.locator('polyline')).toHaveCount(1)
  await expect(main.getByRole('img', { name: 'Day P&L since this page opened' })).toHaveAttribute('data-sign', /^-?[01]$/)
})

test("E-30 choosing another card switches the positions and fills to that agent's own account", async ({ page }) => {
  const fills: string[] = []
  await page.route('**/v0/trades?*', (route) => {
    const account = new URL(route.request().url()).searchParams.get('account') ?? ''
    fills.push(account)
    const qty = account.endsWith('inr-25000') ? 1 : 25
    return route.fulfill({
      json: {
        items: [{ id: `t-${account}`, orderId: `o-${account}`, accountId: account, symbol: 'CIPLA', side: 'buy', product: 'intraday', qty, price: 227_300, charges: 1_556, realisedPnl: 0, t: Date.now(), basis: 'live' }],
        next: null,
      },
    })
  })
  await visit(page, '/predictions/in-action')
  await expect(firstPosition(page)).toHaveText(['CIPLA', '25', '2,273.00', /[\d,]+\.\d{2}/, /[+-]?₹[\d,]+\.\d{2}/])
  const trades = page.getByRole('region', { name: 'Fills today' }).getByRole('table', { name: 'Trades' })
  await expect(trades.locator('tbody tr').first().getByRole('cell').nth(3)).toHaveText('25')

  await card(page, 'Agent ₹25,000').getByRole('link').click()
  await expect(page).toHaveURL('/predictions/in-action?agent=inr-25000')
  await expect(card(page, 'Agent ₹25,000').getByRole('link')).toHaveAttribute('aria-current', 'true')
  await expect(positionsTable(page).locator('tbody tr')).toHaveCount(8)
  await expect(firstPosition(page).nth(1)).toHaveText('1')
  await expect(trades.locator('tbody tr').first().getByRole('cell').nth(3)).toHaveText('1')
  expect(fills.at(-1), "the fills are asked for with the chosen agent's account").toBe('agent-account-inr-25000')
  await expect(page.getByRole('navigation', { name: 'Sessions' })).toContainText('The agent has not run a session yet.')
})

test("E-30 an agent stopped by its loss limit says so from its journal, and the 15:15 square-off shows", async ({ page }) => {
  const today = istToday(Date.now())
  await page.route('/v0/agent/days?agent=inr-15000', (route) => route.fulfill({ json: { items: [{ session: today, orders: 8 }], next: null } }))
  await page.route(`/v0/agent/days/${today}?agent=inr-15000`, (route) =>
    route.fulfill({ json: { session: today, account: 'Agent ₹15,000', lossStop: { at: `${today}T11:42:05`, dayPnl: -22_500, closed: ['CIPLA'] } } }),
  )
  await page.route(ACCOUNTS_ROUTE, async (route) => {
    const body = await (await route.fetch()).json()
    const items = body.items.map((a: { agentId: string }) => (a.agentId === 'inr-50000' ? { ...a, openPositions: 0, positions: [] } : a))
    await route.fulfill({ json: { items, asOfT: Date.parse(`${today}T15:20:00+05:30`) } })
  })
  await visit(page, '/predictions/in-action')
  await expect(card(page, 'Agent ₹15,000')).toContainText('Stopped by its loss limit at 11:42:05')
  await expect(card(page, 'Agent ₹50,000')).toContainText('Squared off at 15:15')
  await expect(card(page, 'Agent ₹10,000')).toContainText('Squaring off at 15:15')
  await expect(card(page, 'Agent ₹5,00,000')).toContainText('Not traded yet today')
})

test("E-30 without the engine's agent accounts the owner's board comes live from the stream", async ({ page }) => {
  const now = Date.now()
  const account = (id: string, name: string, dayPnl: number) => ({
    id, name, profile: 'aggressive', startingCapital: 100_000_000, equity: 100_000_000 + dayPnl, cash: 0, usedMargin: 0, availableMargin: 0,
    dayPnl, totalPnl: dayPnl, realisedPnlToday: 0, chargesToday: 15_556, exposurePct: 0, maxDrawdownPct: 0, tradesTotal: 2, catchingUp: false,
  })
  const order = (id: string, status: string) => ({
    id, accountId: 'acc-main', symbol: 'CIPLA', side: 'buy', product: 'intraday', kind: 'market', qty: 36, filledQty: status === 'filled' ? 36 : 0,
    validity: 'day', status, createdT: now, updatedT: now,
  })
  const position = { accountId: 'acc-main', symbol: 'CIPLA', product: 'intraday', qty: 36, avgPrice: 136_400, ltp: 137_000, pnl: 21_600, dayPnl: 21_600, realisedPnl: 0 }
  let socket: { send: (text: string) => void } | undefined
  await page.routeWebSocket('**/v0/stream', (ws) => {
    socket = ws
    ws.onMessage((text) => {
      const msg = JSON.parse(String(text))
      if (msg.op === 'ping') ws.send(JSON.stringify({ type: 'pong', t: msg.t, serverT: Date.now() }))
      if (msg.op !== 'snapshot') return
      const items = [
        ...(msg.topics.includes('accounts') ? [account('acc-main', 'Morning Edge agent', 12_345), account('acc-demo', 'Mock account', 0)].map((a) => ({ type: 'account', account: a })) : []),
        ...(msg.topics.includes('orders') ? [order('o1', 'filled'), order('o2', 'rejected')].map((o) => ({ type: 'order', order: o })) : []),
        ...(msg.topics.includes('positions') ? [{ type: 'position', position }] : []),
      ]
      ws.send(JSON.stringify({ type: 'snapshot', topics: msg.topics, items }))
    })
  })
  await page.route(ACCOUNTS_ROUTE, (route) => route.fulfill({ status: 404, json: { code: 'not_found', message: 'no route' } }))
  await visit(page, '/predictions/in-action')
  const main = card(page, 'Morning Edge agent')
  await expect(main).toContainText('+₹123.45+0.01%')
  await expect(main).toContainText('Open 1')
  await expect(main).toContainText('Filled 1 of 2')
  await expect(card(page, 'Agent ₹10,000')).toContainText(`Open ${MISSING}`)
  await expect(firstPosition(page)).toHaveText(['CIPLA', '36', '1,364.00', '1,370.00', '+₹216.00'])
  socket?.send(JSON.stringify({ type: 'account', account: account('acc-main', 'Morning Edge agent', -5_000) }))
  await expect(main).toContainText('-₹50.00-0.01%')
})

test('E-31 when the agents are public, anyone signed in watches the board and journals and changes nothing', async ({ page }) => {
  const errors = watchConsole(page)
  await page.goto('/v0/auth/dev?guest=1&public=1')
  await page.getByRole('dialog', { name: 'Before you continue' }).getByRole('button', { name: 'I accept' }).click()
  await visit(page, '/predictions/in-action')
  await expect(page.getByText("Watching PolarBear's paper agents live")).toBeVisible()
  await expect(cards(page)).toHaveCount(8)
  await expect(card(page, 'Morning Edge agent')).toContainText('Filled 17 of 24')
  await expect(budget(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0)
  await expect(positionsTable(page).locator('tbody tr')).toHaveCount(17)
  await expect(page.getByRole('region', { name: 'Fills today' }), "an agent's account is the owner's to read").toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Sessions' }).getByRole('link')).toHaveCount(2)
  await expect(page.getByRole('region', { name: 'Orders' })).toBeVisible()
  await card(page, 'Agent ₹25,000').getByRole('link').click()
  await expect(firstPosition(page).nth(1)).toHaveText('1')
  expect(errors).toEqual([])
})
