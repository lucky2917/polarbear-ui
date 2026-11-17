import { expect, test } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

test('the desk works out a call from a script and from your own entry, reviews it, and tests every script', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/desk')
  await expect(page.getByRole('heading', { level: 1, name: 'Call desk' })).toBeVisible()

  await expect(page, 'the desk opens on the at-the-money call').toHaveURL(/token=45406/)
  await page.getByRole('button', { name: /NIFTY17NOV2625400CE/ }).click()
  const call = page.getByRole('region', { name: /NIFTY17NOV2625400CE · 2026-11-17/ })
  await expect(call.getByRole('status')).toContainText('Stopped at 41.25 after 6 targets')
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await call.getByRole('button', { name: 'Copy levels' }).click()
  await expect(page.getByText('Levels copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'NIFTY17NOV2625400CE: entry above 51.55, SL 41.25. Targets 10% 56.70, 16.66% 60.15, 25% 64.45, 50% 77.30, 75% 90.20, 100% 103.10.',
  )
  await expect(call).toContainText('ENTRY')
  await expect(call).toContainText('51.55')
  await expect(call.getByRole('row', { name: /^100%/ })).toContainText('hit')
  await expect(page.getByRole('region', { name: 'Review before the trade' })).toContainText('Opening range break: high of 09:15 to 09:30 was 51.55')

  await page.getByRole('radiogroup', { name: 'Script' }).getByText('Your own entry').click()
  await page.getByRole('textbox', { name: 'Entry above' }).fill('60.55')
  await page.getByRole('textbox', { name: 'Stop', exact: true }).fill('49')
  await page.getByLabel('Called at').fill('11:00')
  await page.getByRole('button', { name: 'Work it out' }).click()
  const after = page.getByRole('region', { name: 'Review after the trigger' })
  await expect(after).toContainText('Filled 60.55')
  await expect(after.getByRole('row', { name: /100% \(best\)/ })).toContainText('+₹3,871.65')
  await expect(page).toHaveURL(/script=manual/)

  await page.getByRole('button', { name: 'Test on the last 10 sessions' }).click()
  const best = page.getByRole('region', { name: 'Which script works best' })
  await expect(best).toContainText('Best on these 10 sessions: Morning high break, booking at 50%')
  await expect(best.getByRole('row', { name: /VWAP reclaim/ })).toContainText('15 of 18')
  expect(errors).toEqual([])
})

test('the desk and its link are only there for its members', async ({ page }) => {
  // A phone keeps the desk under More, so the link is looked for in the rail itself, shown or not.
  const deskLink = page.locator('nav[aria-label="Main"] a[href="/desk"]')
  await signIn(page)
  await expect(deskLink).toHaveCount(1)
  await page.context().clearCookies()
  await signIn(page, { guest: true })
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(deskLink).toHaveCount(0)
  await page.goto('/desk')
  await expect(page).toHaveURL('/')
})
