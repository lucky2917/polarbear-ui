import { expect, test } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { signIn, visit, watchConsole } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('E-38 every past day: backtest and live apart, a year, a losing day and back', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/predictions')
  await page.getByRole('link', { name: 'See every past day' }).click()
  await expect(page).toHaveURL('/predictions/history')

  const record = page.getByRole('region', { name: 'Record' })
  await expect(record.getByRole('region', { name: 'Backtest' })).toContainText('Rebuilt later, for the days before 22 Oct 2026.')
  await expect(record.getByRole('region', { name: 'Live' })).toContainText('published before 09:15')
  await expect(record.getByRole('region', { name: 'Live' })).toContainText('Too few sessions to judge yet.')
  await expect(record).toContainText('Every result is after 10.63 bps of charges a trade.')
  await expect(record.getByRole('region', { name: 'How these days were made' })).toContainText('not a clean test')

  // The newest year opens first; it mixes both kinds of day, and says the record above keeps them apart.
  const days = page.getByRole('region', { name: 'Every day' })
  await expect(page.getByRole('radio', { name: '2026' })).toBeChecked()
  await expect(days).toContainText('The record above keeps them apart.')
  await page.getByRole('radio', { name: '2025' }).click()
  await expect(page).toHaveURL('/predictions/history?year=2025')
  await expect(days.getByRole('region', { name: 'March 2025' }).getByRole('link')).toContainText('▲ +54.4 bps')
  const losing = days.getByRole('region', { name: 'April 2025' }).getByRole('link')
  await expect(losing).toContainText('▼ -139.7 bps')
  await expect(losing).toContainText('Backtest')
  await losing.click()

  await expect(page).toHaveURL('/predictions/history?session=2025-04-07')
  await expect.poll(() => page.locator('main').evaluate((main) => main.scrollTop), 'the day opens at its top').toBe(0)
  const day = page.getByRole('article', { name: 'Monday 07 Apr 2025' })
  await expect(day).toContainText('Model: Mock: learned 2016 to 2023, checked on 2024')
  await expect(day).toContainText('▼ -139.7 bps after charges')
  await expect(day.getByRole('region', { name: 'Report' }).getByRole('listitem')).toHaveCount(8)
  await expect(day.getByRole('region', { name: 'Report' }).getByRole('listitem').first()).toHaveText('Mock: Lost 140 bps after charges (-1.40%).')
  await expect(day.getByRole('table', { name: 'Likely leaders' }).locator('tbody tr')).toHaveCount(5)
  await expect(day.getByRole('table', { name: 'Likely laggards' }).locator('tbody tr')).toHaveCount(5)
  await expect(day.getByRole('table', { name: 'Likely leaders' }).getByRole('link', { name: 'HINDALCO' })).toHaveAttribute('href', '/predictions/HINDALCO')
  await expect(day.getByRole('region', { name: 'Dropped by the gap check' })).toContainText('ADANIENT')
  await expect(day.getByRole('region', { name: 'The market that day' })).toContainText('-3.42%')
  await expect(page.locator('main'), 'the lists are predictions, not calls').not.toContainText(/\b(Buys?|Sells?)\b/)

  await page.getByRole('link', { name: 'Back to 2025' }).click()
  await expect(page).toHaveURL('/predictions/history?year=2025')
  await expect(page.getByRole('radio', { name: '2025' })).toBeChecked()
  expect(errors).toEqual([])
})

test('E-38 a live day shows when it was published, and a year or day without history says so', async ({ page }) => {
  await visit(page, '/predictions/history?session=2026-10-22')
  const day = page.getByRole('article', { name: 'Thursday 22 Oct 2026' })
  await expect(day).toContainText('Published 22 Oct 2026, 09:06:20 IST')
  await expect(day).toContainText('Live')
  await expect(day).not.toContainText('Model:')
  await expect(day.getByRole('region', { name: 'The market that day' })).toContainText('+0.42%')

  await visit(page, '/predictions/history?session=2026-10-20')
  await expect(page.getByRole('region', { name: 'The market that day' }), 'no NIFTY 50 on disk that day').toContainText(`NIFTY 50${MISSING}`)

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
