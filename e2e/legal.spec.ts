import { expect, test, type Page } from '@playwright/test'
import { expectTheme, signIn, visit, watchConsole } from './helpers.ts'

const SUPPORT = 'support@polarbearr.app'
const OPERATOR = 'PolarBear is run by Gandreddi Ravi Sankar, a sole proprietor in India.'
const OPERATOR_EMAIL = 'arjun.gandreddi2005@gmail.com'
const PAGES = [
  { path: '/terms', link: 'Terms', title: 'Terms of use', dated: true },
  { path: '/privacy', link: 'Privacy', title: 'Privacy policy', dated: true },
  { path: '/refunds', link: 'Refunds', title: 'Refunds and cancellation', dated: false },
  { path: '/contact', link: 'Contact', title: 'Contact us', dated: false },
]
const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('signed out, every policy opens on its own with the support address and the operator, and only Terms and Privacy carry a date', async ({ page }) => {
  const errors = watchConsole(page)
  for (const { path, link, title: name, dated } of PAGES) {
    await page.goto(path)
    await expect(title(page, name)).toBeVisible()
    await expect(page.getByRole('link', { name: SUPPORT }).first()).toHaveAttribute('href', `mailto:${SUPPORT}`)
    await expect(page.getByRole('navigation', { name: 'Policies' }).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('Last updated 8 November 2026')).toHaveCount(dated ? 1 : 0)
    await expect(page.getByRole('contentinfo')).toContainText(OPERATOR)
    await expect(page.getByRole('contentinfo').getByRole('link', { name: OPERATOR_EMAIL })).toHaveAttribute('href', `mailto:${OPERATOR_EMAIL}`)
    await expect(page.getByRole('navigation', { name: 'Main' }), 'no app shell, and no sign-in needed').toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('the policies say what the service is and what it keeps, in the facts the engine runs on', async ({ page }) => {
  await page.goto('/terms')
  const terms = page.getByRole('article')
  await expect(terms).toContainText('Everything on PolarBear is paper trading. PolarBear places no real orders')
  await expect(terms).toContainText('Investments in the securities market are subject to market risks.')
  await expect(terms).toContainText('₹899 a month, GST included, with 1,000 credits for each paid month')
  await expect(terms).toContainText('60 credits for ₹99, 250 for ₹299 and 600 for ₹599')
  await expect(terms).toContainText('These terms are governed by the laws of India.')
  await expect(terms).toContainText(OPERATOR)

  await page.goto('/privacy')
  const privacy = page.getByRole('article')
  await expect(privacy).toContainText('Your tradebook file is read to build your Trade check report and is not stored.')
  await expect(privacy).toContainText('Australia (Amazon Web Services, Sydney)')
  await expect(privacy).toContainText('There are no advertising or tracking cookies.')

  await page.goto('/refunds')
  const refunds = page.getByRole('article')
  await expect(refunds).toContainText('We do not give partial refunds for a month that has already started.')
  await expect(refunds).toContainText('within 5 to 7 working days of our confirmation')
})

test('the landing footer links every policy, and a policy opens at its top', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('contentinfo')).toContainText(OPERATOR)
  const footer = page.getByRole('contentinfo').getByRole('navigation', { name: 'Legal' })
  await expect(footer.getByRole('link')).toHaveText(PAGES.map((p) => p.link))
  await footer.getByRole('link', { name: 'Refunds' }).click()
  await expect(page).toHaveURL('/refunds')
  await expect(title(page, 'Refunds and cancellation')).toBeInViewport()
  // The contents list sits beside the text on a wide screen only.
  if ((page.viewportSize()?.width ?? 1440) < 1024) return
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Credit packs' }).click()
  await expect(page.getByRole('heading', { name: 'Credit packs' })).toBeInViewport()
})

test("the app's footer links every policy", async ({ page }) => {
  await signIn(page)
  await visit(page, '/predictions')
  const footer = page.getByRole('contentinfo').getByRole('navigation', { name: 'Legal' })
  await expect(footer.getByRole('link')).toHaveText(PAGES.map((p) => p.link))
  await footer.getByRole('link', { name: 'Privacy' }).click()
  await expect(page).toHaveURL('/privacy')
  await expect(title(page, 'Privacy policy')).toBeVisible()
})

test('the policies keep to the theme and never scroll sideways', async ({ page }) => {
  await page.goto('/terms')
  await expect(title(page, 'Terms of use')).toBeVisible()
  const theme = (await page.evaluate(() => localStorage.getItem('pb-theme'))) === 'light' ? 1 : 0
  await expectTheme(page, theme)
  for (const { path } of PAGES) {
    await page.goto(path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0)
  }
})
