import { expect, test } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const hero = (page: import('@playwright/test').Page) => page.locator('main header').first()
// No page may say what a service costs in credits (D-106).
const PRICED = /\d+ credits? (a|per|for (a|each)) (question|backtest|draft|check)|costs? \d+ credits?/i

test('E-36 Your PolarBear opens on the balance, shows the credits as a month, the plan with its cancel and every change', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/you')
  await expect(hero(page).getByRole('heading', { level: 1 })).toHaveText('Your PolarBear')
  await expect(hero(page)).toContainText(/1,002credits left\. Pro, renews \d\d \w{3} \d{4}\./)
  const credits = page.getByRole('region', { name: 'Your credits' })
  await expect(credits.getByRole('figure', { name: 'Your credits this month' })).toContainText(/Your credits last until about \d\d \w{3} \d{4} at your pace\./)
  const manage = credits.getByRole('region', { name: 'Manage plan' })
  await expect(manage.getByRole('button', { name: 'Cancel plan' })).toBeDisabled()
  await expect(manage).toContainText('Cancelling takes one step, with no questions asked, once payments open.')
  await expect(page.getByRole('region', { name: 'History' }).getByRole('listitem')).toContainText(['Pro credits+1,000', 'Free credits+30', 'Research Desk question-14'])
  await expect(page.locator('main')).not.toContainText(PRICED)
  expect(errors).toEqual([])
})

test('E-36 a free plan sees the month ahead and the way to Pro, and no use this week says so', async ({ page }) => {
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/you')
  await expect(page.getByRole('figure', { name: 'Your credits this month' })).toContainText('You used no credits in the last 7 days.')
  await expect(page.getByRole('region', { name: 'Manage plan' })).toContainText('Free plan')
  await expect(page.getByRole('link', { name: 'See Pro and the credit packs' })).toHaveAttribute('href', '/pricing')
})

test('E-38 product news is off until turned on, saved as it changes, and a refused save puts it back', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/you')
  const emails = page.getByRole('region', { name: 'Emails' })
  const news = emails.getByRole('switch', { name: 'Product news' })
  await expect(news).not.toBeChecked()
  await expect(emails).toContainText('Emails about your account always come: the welcome, your receipts, and notices about your plan and credits.')
  const saved = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/v0/me/email-prefs'))
  await news.click()
  expect((await saved).postDataJSON()).toEqual({ news: true })
  await expect(news).toBeChecked()
  await page.reload()
  await expect(emails.getByRole('switch', { name: 'Product news' })).toBeChecked()

  await page.route('/v0/me/email-prefs', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: { code: 'internal', message: 'x' } }) : route.fallback()))
  await emails.getByRole('switch', { name: 'Product news' }).click()
  await expect(emails.getByRole('alert')).toHaveText('Your email choice could not be saved. Try again.')
  await expect(emails.getByRole('switch', { name: 'Product news' })).toBeChecked()
  expect(errors.filter((e) => !e.includes('500'))).toEqual([])
})

test('E-38 email choices that cannot be read say so and Retry reads them', async ({ page }) => {
  await signIn(page)
  await page.route('/v0/me/email-prefs', (route) => route.fulfill({ status: 503, json: { code: 'unavailable', message: 'x' } }))
  await visit(page, '/you')
  const emails = page.getByRole('region', { name: 'Emails' })
  await expect(emails.getByRole('alert')).toContainText('Could not load your email choices.')
  await page.unroute('/v0/me/email-prefs')
  await emails.getByRole('button', { name: 'Retry' }).click()
  await expect(emails.getByRole('switch', { name: 'Product news' })).not.toBeChecked()
})

test('E-39 pricing leads with the one plan, shows the credits as a month, puts the policies by the pay buttons and prices no service', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/pricing')
  await expect(hero(page)).toContainText('₹899a month for Pro, with 1,000 credits each paid month and every Pro feature.')
  await expect(hero(page)).toContainText('Free starts you with 30 credits, once. Credit packs top up any plan, and their credits never expire.')
  await expect(page.getByRole('region', { name: 'Your credits' })).toContainText('You are on Free with 30 credits.')
  await expect(page.getByRole('figure', { name: 'Your credits this month' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pro', exact: true })).toContainText("A month's credits end with that month; they do not roll over.")
  const packs = page.getByRole('region', { name: 'Credit packs' }).getByRole('listitem')
  await expect(packs).toHaveText([/₹9960 credits/, /₹299250 credits/, /₹599600 credits/])
  const policies = page.getByRole('navigation', { name: 'Policies' })
  await expect(policies.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
  await expect(policies.getByRole('link', { name: 'Refunds' })).toHaveAttribute('href', '/refunds')
  await expect(page.locator('main')).not.toContainText(PRICED)
  expect(errors).toEqual([])
})
