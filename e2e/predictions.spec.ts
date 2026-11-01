import { expect, test, type Page } from '@playwright/test'
import { signIn, visit } from './helpers.ts'

const lists = (page: Page) => page.getByRole('region', { name: 'Morning Edge' })
const table = (page: Page, name: 'Likely leaders' | 'Likely laggards') => page.getByRole('table', { name: new RegExp(`^${name}`) })
const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('E-16 the session shows its lists, labels and no short-term direction', async ({ page }) => {
  await visit(page, '/predictions')
  await expect(page.getByText("They place no orders. Forecast, not advice.", { exact: false })).toBeVisible()
  await expect(page.getByText('These numbers are invented.', { exact: false })).toBeVisible()
  await expect(lists(page).getByRole('heading', { name: 'Friday 30 Oct 2026' })).toBeVisible()
  await expect(lists(page).getByText('Final at 09:06:15 after the gap check')).toBeVisible()
  await expect(lists(page).getByText('edge-2026-10-21')).toBeVisible()
  await expect(table(page, 'Likely leaders')).toHaveAccessibleName('Likely leaders may do better than the market today')
  await expect(table(page, 'Likely leaders').locator('tbody tr')).toHaveCount(25)
  if (isMobile(page)) {
    await expect(table(page, 'Likely laggards')).toBeHidden()
    await page.getByRole('radio', { name: 'Laggards' }).check()
  }
  await expect(table(page, 'Likely laggards')).toHaveAccessibleName('Likely laggards may do worse than the market today')
  await expect(table(page, 'Likely laggards').locator('tbody tr')).toHaveCount(25)
  await expect(page.getByRole('region', { name: 'Dropped by the gap check' })).toContainText('GALLANTT')
  await expect(page.locator('main')).not.toContainText(/chance up|[▲▼]/)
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
    if (['2026-10-27', '2026-10-26'].includes(session)) await expect(lists(page).getByRole('table')).toHaveCount(0)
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

test('E-16 the models view names the Morning Edge lists likely leaders and laggards, never buy and sell', async ({ page }) => {
  await visit(page, '/models')
  const ladder = page.getByRole('table', { name: 'Morning Edge chances to beat the 500' })
  await expect(ladder.getByRole('columnheader')).toHaveText(['Likely laggards', 'Likely leaders'])
  await expect(page.getByText('Leaders and laggards', { exact: true }).filter({ visible: true })).toHaveCount(1)
  await expect(page.locator('main')).not.toContainText(/\b(Buy|Sell) list|Buy and sell/)
})
