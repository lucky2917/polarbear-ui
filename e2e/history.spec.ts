import { expect, test } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('E-38 every past day: backtest and live apart, a year, a losing day and back', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/predictions')
  await page.getByRole('link', { name: 'See every past day' }).click()
  await expect(page).toHaveURL('/predictions/history')

  // The hero counts the sessions from the record itself, never one figure summed across backtest and live (D-97).
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every session since 2025, after charges.')
  await expect(page.getByText('sessions: 4 rebuilt as a backtest and 2 published live before the open, never added together.')).toBeVisible()
  const record = page.getByRole('region', { name: 'Record' })
  await expect(record.getByRole('region', { name: 'Backtest' })).toContainText('Rebuilt later, for the days before 22 Oct 2026.')
  await expect(record.getByRole('region', { name: 'Live' })).toContainText('published before 09:15')
  await expect(record.getByRole('region', { name: 'Live' })).toContainText('Too few sessions to judge yet.')
  await expect(record).toContainText('Every result is after 10.63 bps of charges a trade.')
  await expect(page.getByRole('region', { name: 'How these days were made' })).toContainText('not a clean test')

  // D-103: every session is a square, backtest and live days in bands of their own.
  const every = page.getByRole('region', { name: 'Every session' })
  await expect(every.getByRole('region', { name: 'Live days in 2026' }).getByRole('link').first()).toBeVisible()
  await expect(every.getByRole('region', { name: 'Backtest days in 2026' })).toBeVisible()

  // The newest year opens first, and a year with both kinds of day sums each kind on its own.
  const days = page.getByRole('region', { name: 'A year in detail' })
  await expect(page.getByRole('radio', { name: '2026' })).toBeChecked()
  await expect(days.getByRole('region', { name: 'Backtest in 2026' })).toContainText('+108.9 bps')
  await expect(days.getByRole('region', { name: 'Live in 2026' })).toContainText('+14.0 bps')
  await page.getByRole('radio', { name: '2025' }).click()
  await expect(page).toHaveURL('/predictions/history?year=2025')
  await expect(days.getByRole('region', { name: 'Backtest in 2025' })).toBeVisible()
  await expect(days.getByRole('region', { name: 'Live in 2025' })).toHaveCount(0)
  const year = every.getByRole('region', { name: 'Backtest days in 2025' })
  await expect(year.getByRole('link', { name: /, backtest: ▲ \+236\.7 bps after charges$/ })).toHaveCount(1)
  const losing = year.getByRole('link', { name: /04 Mar 2025, backtest: ▼ -121\.1 bps after charges$/ })
  await losing.click()

  await expect(page).toHaveURL('/predictions/history?session=2025-03-04')
  await expect.poll(() => page.locator('main').evaluate((main) => main.scrollTop), 'the day opens at its top').toBe(0)
  const day = page.getByRole('article', { name: 'Tuesday 04 Mar 2025' })
  await expect(day).toContainText('Model: Mock: learned 2016 to 2023, checked on 2024')
  await expect(day.getByText('▼ -121.1 bps', { exact: true })).toBeVisible()
  await expect(day).toContainText('that day, after charges')
  await expect(day.getByRole('region', { name: 'Report' }).getByRole('listitem')).toHaveCount(5)
  await expect(day.getByRole('region', { name: 'Report' }).getByRole('listitem').first()).toHaveText('Mock: Lost 121 bps after charges (-1.21%).')
  await expect(day.getByRole('table', { name: 'Likely leaders' }).locator('tbody tr')).toHaveCount(25)
  await expect(day.getByRole('table', { name: 'Likely laggards' }).locator('tbody tr')).toHaveCount(25)
  await expect(day.getByRole('table', { name: 'Likely leaders' }).getByRole('link', { name: 'PETRONET' })).toHaveAttribute('href', '/predictions/PETRONET')
  await expect(day.getByRole('region', { name: 'Dropped by the gap check' })).toContainText('RRKABEL')
  await expect(day.getByRole('region', { name: 'The market that day' })).toContainText('+2.01%')
  await expect(page.locator('main'), 'the lists are predictions, not calls').not.toContainText(/\b(Buys?|Sells?)\b/)

  await page.getByRole('link', { name: 'Back to 2025' }).click()
  await expect(page).toHaveURL('/predictions/history?year=2025')
  await expect(page.getByRole('radio', { name: '2025' })).toBeChecked()
  expect(errors).toEqual([])
})

test('E-38 a live day shows when it was published and no model id, and a year or day without history says so', async ({ page }) => {
  await visit(page, '/predictions/history?session=2026-10-22')
  const day = page.getByRole('article', { name: 'Thursday 22 Oct 2026' })
  await expect(day).toContainText('Published 22 Oct 2026, 08:51:18 IST')
  await expect(day).toContainText('Live')
  await expect(day, 'design section 11: no internal model id').not.toContainText(/Model:|edge-2026/)
  await expect(day.getByRole('region', { name: 'The market that day' })).toContainText('-0.50%')

  await visit(page, '/predictions/history?year=2019')
  await expect(page.getByText('No history for 2019.')).toBeVisible()
  await visit(page, '/predictions/history?session=2025-03-08')
  await expect(page.getByText('The history has no session on 2025-03-08.')).toBeVisible()
})

test('E-38 the Track record opens the history', async ({ page }) => {
  await visit(page, '/track-record')
  await page.getByRole('region', { name: 'Morning Edge' }).getByRole('link', { name: 'See every past day' }).click()
  await expect(page).toHaveURL('/predictions/history')
})

test("a free plan's past day shows its result and top 5 a side, with Pro's parts as locks that say what they hold", async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page, { guest: true })
  await visit(page, '/predictions/history?session=2025-03-04')
  const day = page.getByRole('article', { name: 'Tuesday 04 Mar 2025' })
  await expect(day.getByText('▼ -121.1 bps', { exact: true })).toBeVisible()
  const report = day.getByRole('region', { name: 'Report' })
  await expect(report).toContainText("What went right and wrong that dayPro shows the day's report in plain words.")
  await expect(report.getByRole('link', { name: /^Pro · ₹899 a month: What went right and wrong that day$/ })).toHaveAttribute('href', '/pricing')
  const leaders = day.getByRole('table', { name: 'Likely leaders' }).locator('tbody tr')
  await expect(leaders).toHaveCount(5)
  await expect(leaders.first().locator('td').nth(3), 'no weight on a free plan').toHaveText('—')
  await expect(day.getByText('20 more likely leaders and 20 more likely laggards that day, with how each did')).toBeVisible()
  expect(errors).toEqual([])
})
