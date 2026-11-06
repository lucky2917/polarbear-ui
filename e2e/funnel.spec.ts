import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const funnel = (page: Page) => page.getByRole('region', { name: /^How (today's|these) picks were made$/ })
// The funnel counts the picks; the dawn board above it names them and colours each by its move (D-102).
const tiles = (page: Page, list: 'Likely leaders' | 'Likely laggards') => page.getByRole('list', { name: new RegExp(`^${list}`) }).getByRole('link')
// The mock's latest session; live prices flow into the funnel only while the browser's clock is on that day.
const SESSION_MORNING = new Date('2026-10-30T11:00:00+05:30')

const LIVE = {
  session: '2026-10-30',
  asOfT: Date.parse('2026-10-30T10:42:15+05:30'),
  picks: 50,
  priced: 50,
  universe: 500,
  universePriced: 496,
  netBps: 8.5,
  leadersMove: 0.004,
  laggardsMove: -0.002,
  average: 0.001,
  leadersBeating: 0.64,
  laggardsLagging: 0.56,
  said: 0.5531,
  byPick: [
    { symbol: 'CIPLA', side: 'buy', move: 0.012, ltp: 138_000 },
    { symbol: 'HINDALCO', side: 'buy', move: -0.003, ltp: 88_400 },
  ],
}

test('E-34 the funnel shows how the picks were made from the edge file, and the live score flows into it', async ({ page }) => {
  await signIn(page)
  const errors = watchConsole(page)
  await page.clock.setFixedTime(SESSION_MORNING)
  await visit(page, '/predictions')
  const f = funnel(page)
  await expect(f).toContainText('Ranked500stocks ranked by the model')
  await expect(f).toContainText('NSE data through 29 Oct 2026')
  await expect(f).toContainText('Gap checkRan on the pre-open prices')
  await expect(f.getByRole('list', { name: 'Dropped by the gap check' }).getByRole('listitem')).toHaveText(['GALLANTT-2.95%', 'KRN-4.99%'])
  await expect(tiles(page, 'Likely leaders')).toHaveCount(25)
  // A phone's board shows one list at a time.
  if ((page.viewportSize()?.width ?? 1440) < 768) await page.getByRole('radio', { name: 'Laggards' }).check()
  await expect(tiles(page, 'Likely laggards')).toHaveCount(25)
  if ((page.viewportSize()?.width ?? 1440) < 768) await page.getByRole('radio', { name: 'Leaders' }).check()
  await expect(f.getByRole('heading', { name: '25 likely leaders may do better than the market today' })).toBeVisible()
  await expect(f.getByText(/^[+-]?\d+\.\d bps$/).first()).toBeAttached()
  await expect(f).toContainText('net per trade after 10.63 bps')
  await expect(f).toContainText(/\d+ of 25 leaders beating, \d+ of 25 laggards lagging/)
  await expect(f).toContainText("Live, unofficial; the official score uses NSE's open and close after 17:45.")
  await expect(f.getByRole('heading', { name: "How today's picks were made" })).toBeVisible()
  await expect(f).not.toContainText(/\b(Buys?|Sells?)\b/)
  await tiles(page, 'Likely leaders').first().click()
  await expect(page).toHaveURL('/predictions/CIPLA')
  expect(errors).toEqual([])
})

test("E-34 each refresh of the live score moves the funnel's numbers and colours the picks by their move", async ({ page }) => {
  await signIn(page)
  let answer = LIVE
  await page.route('**/v0/edge/live?*', (route) => route.fulfill({ json: answer }))
  await page.clock.install({ time: SESSION_MORNING })
  await visit(page, '/predictions')
  const f = funnel(page)
  await expect(f.getByText('+8.5 bps', { exact: true }).first()).toBeAttached()
  await expect(f).toContainText('16 of 25 leaders beating, 14 of 25 laggards lagging')
  await expect(f).toContainText('as of 10:42:15')
  const cipla = tiles(page, 'Likely leaders').filter({ hasText: /^CIPLA$/ })
  await expect(cipla.locator('xpath=..')).toHaveAttribute('data-sign', '1')
  await expect(cipla.locator('xpath=..')).toHaveAttribute('data-right', 'true')
  await expect(tiles(page, 'Likely leaders').filter({ hasText: /^HINDALCO$/ }).locator('xpath=..')).toHaveAttribute('data-right', 'false')
  await expect(cipla.locator('xpath=..')).toContainText('▲ +1.20%')
  await expect(f).toContainText(/\d+ of \d+ right so far/)

  answer = { ...LIVE, asOfT: LIVE.asOfT + 30_000, netBps: -3.2, leadersBeating: 0.4, byPick: [{ symbol: 'CIPLA', side: 'buy', move: -0.004, ltp: 136_000 }] }
  await page.clock.runFor(31_000)
  await expect(f.getByText('-3.2 bps', { exact: true }).first()).toBeAttached()
  await expect(f).toContainText('10 of 25 leaders beating')
  await expect(f).toContainText('as of 10:42:45')
  await expect(cipla.locator('xpath=..')).toHaveAttribute('data-sign', '-1')
})

test('E-34 before the open the score waits with its reason; an earlier session shows its official score', async ({ page }) => {
  await signIn(page)
  await page.route('**/v0/edge/live?*', (route) => route.fulfill({ json: { session: '2026-10-30', asOfT: LIVE.asOfT, waiting: 'The market opens at 09:15.', byPick: [] } }))
  await page.clock.setFixedTime(SESSION_MORNING)
  await visit(page, '/predictions')
  await expect(funnel(page)).toContainText('Live scoreThe market opens at 09:15.')
  await visit(page, '/predictions?session=2026-10-29')
  await expect(funnel(page)).toContainText('Official score')
  await expect(funnel(page).getByText('+51.2 bps', { exact: true }).first()).toBeAttached()
  await expect(funnel(page)).toContainText('No pick dropped')
  await expect(funnel(page)).not.toContainText('Live, unofficial')
})

test("E-34 a free plan's funnel counts the picks only Pro sees", async ({ page }) => {
  await signIn(page, { guest: true })
  await visit(page, '/predictions')
  await expect(tiles(page, 'Likely leaders')).toHaveCount(5)
  await expect(funnel(page).getByRole('heading', { name: /^25 likely leaders/ })).toBeVisible()
  await expect(funnel(page)).toContainText('20 more with Pro')
})

test('E-34 a past session not yet scored keeps its picks and asks no live score into the funnel', async ({ page }) => {
  await signIn(page)
  await visit(page, '/predictions')
  await expect(funnel(page).getByRole('heading', { name: 'How these picks were made' })).toBeVisible()
  await expect(tiles(page, 'Likely leaders')).toHaveCount(25)
  await expect(tiles(page, 'Likely leaders').first().locator('xpath=..')).toContainText(/\d+\.\d% chance to beat the 500/)
  await expect(funnel(page)).toContainText('Live score needs market data.')
})
