import { expect, test } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { signIn, visit, watchConsole } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await signIn(page)
})

test('a traded day shows the header, every order with its outcome, what was left out and the close', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/agent')
  await expect(page.getByText('It trades the Morning Edge long-short basket on its paper account under fixed risk rules')).toBeVisible()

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
