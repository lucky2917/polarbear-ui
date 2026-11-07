import { expect, test, type Page } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { signIn, visit, watchConsole } from './helpers.ts'

// The page opens on the session's hero, then the picks, the alerts and the record.
const lists = (page: Page) => page.getByRole('main')
// The dawn board (D-102): each list is a list of cards, one a pick, in the call's order.
const table = (page: Page, name: 'Likely leaders' | 'Likely laggards') => page.getByRole('list', { name: new RegExp(`^${name}`) })
const card = (page: Page, symbol: string) => table(page, 'Likely leaders').getByRole('listitem').filter({ has: page.getByRole('link', { name: symbol, exact: true }) })
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('E-16 the session shows its lists, labels and no short-term direction', async ({ page }) => {
  await visit(page, '/predictions')
  await expect(page.getByText("They place no orders. Forecast, not advice.", { exact: false })).toBeVisible()
  await expect(page.getByText('These numbers are invented.', { exact: false })).toBeVisible()
  await expect(lists(page).getByText('Friday 30 Oct 2026', { exact: true })).toBeVisible()
  await expect(lists(page).getByText('Final at 09:06:15 after the gap check')).toBeVisible()
  // Design section 11: no model name or internal id in member-facing text.
  await expect(page.locator('main')).not.toContainText('edge-2026-10-21')
  await expect(table(page, 'Likely leaders')).toHaveAccessibleName('Likely leaders may do better than the market today')
  await expect(table(page, 'Likely leaders').getByRole('listitem')).toHaveCount(25)
  if (isMobile(page)) {
    await expect(table(page, 'Likely laggards')).toBeHidden()
    await page.getByRole('radio', { name: 'Laggards' }).check()
  }
  await expect(table(page, 'Likely laggards')).toHaveAccessibleName('Likely laggards may do worse than the market today')
  await expect(table(page, 'Likely laggards').getByRole('listitem')).toHaveCount(25)
  await expect(page.getByRole('region', { name: 'Dropped by the gap check' }).first()).toContainText('GALLANTT')
  await expect(page.locator('main')).not.toContainText(/chance up/)
  const arrowsOutsideMoves = await page.locator('main').evaluate((main) => {
    const copy = main.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[data-move]').forEach((cell) => cell.remove())
    return /[▲▼]/.test(copy.textContent ?? '')
  })
  expect(arrowsOutsideMoves, 'arrows mark only moves since the open, which already happened').toBe(false)
  await expect(page.locator('main'), 'the lists are predictions, not calls').not.toContainText(/\b(Buys?|Sells?)\b/)
})

test('E-17 every edge status says so and shows no lists when there are none', async ({ page }) => {
  const cases: [string, string, string][] = [
    ['2026-10-29', 'Preview', 'final at 09:06:15 after the gap check'],
    ['2026-10-28', 'Final, not gap-checked', 'Mock: not run: NSE pre-open unavailable'],
    ['2026-10-27', 'Unreadable', 'The lists could not be read; nothing is shown'],
    ['2026-10-26', 'No lists', 'No Morning Edge for this session'],
  ]
  for (const [session, chip, line] of cases) {
    await visit(page, `/predictions?session=${session}`)
    await expect(lists(page).getByText(chip, { exact: true })).toBeVisible()
    await expect(lists(page).getByText(line, { exact: false })).toBeVisible()
    if (['2026-10-27', '2026-10-26'].includes(session)) await expect(lists(page).getByRole('list', { name: /^Likely/ })).toHaveCount(0)
  }
})

test('E-17 every analysis state says why and shows no forecast', async ({ page }) => {
  const cases: [string, string][] = [
    ['HDFCBANK', 'No analysis: the data is stale'],
    ['SBIN', 'No analysis: not enough data'],
    ['TCS', 'Our models are working on another stock. Try again in a minute.'],
    ['INFY', 'Our models took too long. Try again.'],
    ['WIPRO', 'Our models are not available right now.'],
    ['NOTASTOCK', 'No analysis for this symbol.'],
  ]
  for (const [symbol, text] of cases) {
    await visit(page, `/predictions/${symbol}`)
    await expect(page.getByText(text)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Ranges' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Big-move risk' })).toHaveCount(0)
  }
})

test('E-18 a list row and an alert open the analysis with ranges, risk and reasons', async ({ page }) => {
  await visit(page, '/predictions')
  await table(page, 'Likely leaders').getByRole('link', { name: 'CIPLA' }).click()
  await expect(page).toHaveURL('/predictions/CIPLA')
  await expect(page.getByText("Likely leaders, 1 of 25, ", { exact: false })).toContainText("of the leaders' money")
  const ranges = page.getByRole('region', { name: 'Ranges' })
  await expect(ranges).toContainText('Next 30 min')
  await expect(ranges).toContainText('Next 60 min')
  await expect(page.getByRole('region', { name: 'Big-move risk' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Reasons' })).toBeVisible()
  const refresh = page.getByRole('button', { name: 'Refresh' })
  await expect(refresh).toBeEnabled()
  await refresh.click()
  await expect(page.getByRole('region', { name: 'Ranges' })).toBeVisible()

  await visit(page, '/predictions')
  const rail = page.getByRole('complementary', { name: 'Alerts' })
  const first = rail.getByRole('listitem').first().getByRole('link')
  const symbol = await first.textContent()
  await first.click()
  await expect(page).toHaveURL(`/predictions/${symbol}`)
})

test('E-19 the track record shows every session and the alerts filters narrow the rail', async ({ page }) => {
  await visit(page, '/predictions')
  const record = page.getByRole('region', { name: 'Track record' })
  await expect(record.getByText('Too few sessions to judge yet.')).toBeVisible()
  const rows = record.getByRole('table', { name: 'Every scored session' }).locator('tbody tr')
  await expect(rows).not.toHaveCount(0)
  await expect(rows.filter({ hasText: '27 Oct 2026' })).toContainText('-106.4 bps')
  await expect(record.getByRole('table', { name: 'Every scored session' }).getByRole('columnheader')).toHaveText(['Session', 'Net per trade', 'Leaders beat', 'Laggards lagged', 'Model said'])
  await expect(record.getByRole('img', { name: 'Cumulative net per trade, by session' })).toBeVisible()

  await visit(page, '/predictions?session=2026-10-23')
  const rail = page.getByRole('complementary', { name: 'Alerts' })
  const items = rail.getByRole('listitem')
  await expect(items).toHaveCount(6)
  await rail.getByRole('radio', { name: 'Risk' }).check()
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('Big-move risk')
  await rail.getByRole('radio', { name: 'All' }).check()
  await rail.getByRole('checkbox', { name: 'Picks only' }).check()
  await expect(rail.getByText('No alerts match.')).toBeVisible()
})

test('E-16 the track record names the Morning Edge lists likely leaders and laggards, never buy and sell', async ({ page }) => {
  await visit(page, '/models')
  await expect(page).toHaveURL('/track-record')
  const edge = page.getByRole('region', { name: 'Morning Edge' })
  await expect(edge).toContainText('likely leaders and laggards')
  await expect(edge.getByRole('region', { name: 'Backtest' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/\b(Buy|Sell) list|Buy and sell/)
})

const LIVE_ROUTE = '**/v0/edge/live?*'
const liveScore = (page: Page) => page.getByRole('region', { name: 'Live score' })
// The session's net after charges is the page's headline (D-102).
const net = (page: Page) => lists(page).getByText(/^[▲▼] [+-]\d+\.\d bps$/)
const sinceOpen = (page: Page, symbol: string) => card(page, symbol).locator('[data-move]')
// The mock's latest session; the lists show live prices only while the browser's clock is on that day.
const SESSION_MORNING = new Date('2026-10-30T11:00:00+05:30')

test("E-32 the live score shows today's net, moves, shares and coverage, each pick's move, and refreshes every 30 s", async ({ page }) => {
  const errors = watchConsole(page)
  await page.clock.install({ time: SESSION_MORNING })
  const first = page.waitForResponse((r) => r.url().includes('/v0/edge/live?session=2026-10-30'))
  await visit(page, '/predictions')
  await first
  const card = liveScore(page)
  await expect(net(page)).toBeVisible()
  await expect(card).toContainText(/Priced 48 of 50, as of \d{2}:\d{2}:\d{2}/)
  for (const label of ["Leaders' move", "Laggards' move", "The 500's average"]) await expect(card).toContainText(new RegExp(`${label}[+-]?\\d+\\.\\d{2}%`))
  await expect(card).toContainText(/Leaders beating\d+%/)
  await expect(card).toContainText(/Laggards lagging\d+%/)
  await expect(card).toContainText("Unofficial, from live prices since the open. The official score uses NSE's official open and close after 17:45.")
  await expect(lists(page)).toContainText('a trade so far today, after 10.63 bps of charges')
  await expect(sinceOpen(page, 'CIPLA')).toHaveText(/^[▲▼] [+-]\d+\.\d{2}% since the open$/)
  await expect(sinceOpen(page, 'CIPLA')).toHaveAttribute('data-sign', /^-?1$/)
  const before = { net: await net(page).textContent(), move: await sinceOpen(page, 'CIPLA').textContent() }

  const second = page.waitForResponse((r) => r.url().includes('/v0/edge/live?session=2026-10-30'))
  await page.clock.fastForward(30_000)
  await second
  await expect.poll(async () => ({ net: await net(page).textContent(), move: await sinceOpen(page, 'CIPLA').textContent() })).not.toEqual(before)
  expect(errors).toEqual([])
})

test('E-32 before the open the live score gives its reason and no figures', async ({ page }) => {
  await page.route(LIVE_ROUTE, (route) =>
    route.fulfill({ json: { session: '2026-10-30', asOfT: Date.now(), waiting: 'The market opens at 09:15.', byPick: [] } }),
  )
  await page.clock.install({ time: SESSION_MORNING })
  await visit(page, '/predictions')
  await expect(liveScore(page)).toContainText('The market opens at 09:15.')
  await expect(liveScore(page)).not.toContainText('net per trade')
  await expect(liveScore(page)).toContainText(/as of \d{2}:\d{2}:\d{2}/)
  await expect(sinceOpen(page, 'CIPLA')).toHaveText(`${MISSING} since the open`)
})

test('E-32 an engine without the live score says so quietly, and the official score replaces it once scored', async ({ page }) => {
  await page.route(LIVE_ROUTE, (route) => route.fulfill({ status: 404, json: { code: 'not_found', message: 'no route' } }))
  await visit(page, '/predictions')
  await expect(liveScore(page)).toContainText('Live score is not available yet')
  await expect(liveScore(page).getByRole('alert')).toHaveCount(0)
  await page.unroute(LIVE_ROUTE)

  const asked: string[] = []
  page.on('request', (r) => r.url().includes('/v0/edge/live') && asked.push(r.url()))
  await visit(page, '/predictions?session=2026-10-28')
  await expect(page.getByRole('region', { name: 'Score' })).toContainText('Official')
  await expect(liveScore(page)).toHaveCount(0)
  expect(asked, 'no live score is asked for once the official one exists').toEqual([])
})

test('E-32 a free plan sees the top 5 of each list with one line for the rest, and the live score locked for Pro', async ({ page }) => {
  const errors = watchConsole(page)
  const asked: string[] = []
  page.on('request', (r) => r.url().includes('/v0/edge/live') && asked.push(r.url()))
  await signIn(page, { guest: true })
  await visit(page, '/predictions')
  await expect(table(page, 'Likely leaders').getByRole('listitem')).toHaveCount(5)
  // The locked-Pro pattern: the lock says exactly what it holds, with Pro's price on its button.
  await expect(page.getByText('20 more likely leaders today, with their chances')).toBeVisible()
  await expect(page.getByRole('link', { name: /20 more likely leaders today, with their chances/ })).toHaveAttribute('href', '/pricing')
  if (isMobile(page)) await page.getByRole('radio', { name: 'Laggards' }).check()
  await expect(table(page, 'Likely laggards').getByRole('listitem')).toHaveCount(5)
  await expect(page.getByText('20 more likely laggards today, with their chances')).toBeVisible()
  await expect(liveScore(page)).toContainText('The live score, as the market moves')
  await expect(liveScore(page).getByRole('link', { name: /^Pro · ₹899 a month: / })).toHaveAttribute('href', '/pricing')
  await expect(net(page)).toHaveCount(0)
  const rail = page.getByRole('complementary', { name: 'Alerts' })
  await expect(rail).toContainText('Every alert as it happensOn your plan each alert arrives 30 minutes late.')
  await expect(rail.getByRole('link', { name: /^Pro · ₹899 a month: Every alert as it happens$/ })).toHaveAttribute('href', '/pricing')
  expect(asked, 'a plan without the live score is never asked for it').toEqual([])
  expect(errors).toEqual([])
})

test("a free plan sees a stock's outlook only for the top 5, and the rest as Pro's lock, never as a chance", async ({ page }) => {
  await signIn(page, { guest: true })
  await visit(page, '/predictions/RELIANCE')
  const reasons = page.getByRole('region', { name: 'Reasons' })
  await expect(reasons.getByRole('link', { name: /^Pro · ₹899 a month: Its Morning Edge outlook today$/ })).toHaveAttribute('href', '/pricing')
  await expect(reasons).not.toContainText('part of Pro')
  await expect(page.getByText("Not in the top 5 of today's lists")).toBeVisible()
  await visit(page, '/predictions/CIPLA')
  await expect(page.getByRole('region', { name: 'Reasons' })).toContainText('55% chance to beat the average of the 500 most traded stocks today')
  await expect(page.getByRole('region', { name: 'Reasons' }).getByRole('link', { name: /^Pro/ })).toHaveCount(0)
})

test("the cards show each pick's move on today's session only, never on a past or officially scored one", async ({ page }) => {
  const errors = watchConsole(page)
  const moves = () => table(page, 'Likely leaders').locator('[data-move]')
  await page.clock.install({ time: new Date('2026-11-02T11:00:00+05:30') })

  await visit(page, '/predictions?session=2026-10-28')
  await expect(page.getByRole('region', { name: 'Score' })).toContainText('Official')
  await expect(table(page, 'Likely leaders').getByRole('listitem')).toHaveCount(25)
  await expect(moves()).toHaveCount(0)

  await visit(page, '/predictions')
  await expect(lists(page).getByText('Friday 30 Oct 2026', { exact: true })).toBeVisible()
  await expect(table(page, 'Likely leaders').getByRole('listitem')).toHaveCount(25)
  await expect(moves(), 'a past session not yet scored').toHaveCount(0)

  await page.clock.setSystemTime(SESSION_MORNING)
  await visit(page, '/predictions')
  await expect(moves()).toHaveCount(25)
  expect(errors).toEqual([])
})
