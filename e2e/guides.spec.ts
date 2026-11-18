import { expect, test, type Page } from '@playwright/test'
import { watchConsole } from './helpers.ts'

const GUIDES = [
  { path: '/brokerage-calculator', link: 'Brokerage calculator', title: 'Brokerage calculator for NSE', search: 'NSE Brokerage Calculator: Charges and Breakeven | PolarBear' },
  { path: '/paper-trading', link: 'Paper trading', title: 'Paper trading for NSE, with every charge', search: 'Paper Trading App for NSE: Free Virtual Trading | PolarBear' },
  { path: '/tradebook-analyzer', link: 'Tradebook analyzer', title: 'Tradebook analyzer: what your trades really made', search: 'Tradebook Analyzer: Your Real P&L After Charges | PolarBear' },
  { path: '/backtesting', link: 'Backtesting', title: 'Backtest a trading idea on NSE, after charges', search: 'Backtest Trading Strategies on NSE Data, No Code | PolarBear' },
]
const canonical = (page: Page) => page.locator('link[rel="canonical"]')
const robots = (page: Page) => page.locator('meta[name="robots"]')

test('signed out, every guide opens on its own with its search title, canonical address and links to the others', async ({ page }) => {
  const errors = watchConsole(page)
  for (const { path, link, title, search } of GUIDES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(page).toHaveTitle(search)
    await expect(canonical(page)).toHaveAttribute('href', `https://polarbearr.app${path}`)
    await expect(robots(page)).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Guides', exact: true }).getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo').getByRole('navigation', { name: 'Tools and guides' }).getByRole('link')).toHaveText(GUIDES.map((g) => g.link))
    await expect(page.getByRole('navigation', { name: 'Main' }), 'no app shell, and no sign-in needed').toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test("the brokerage calculator page prices a trade with the engine's answer", async ({ page }) => {
  await page.goto('/brokerage-calculator')
  const calc = page.getByRole('region', { name: 'What did your last trade really cost?' })
  await expect(calc.locator('[data-value]')).toHaveAttribute('data-value', '₹53.26')
  await expect(calc).toContainText('The price must move 0.11% just to cover charges.')
})

test('sign-in stays out of search, and leaving a guide drops its title and address', async ({ page }) => {
  await page.goto('/tradebook-analyzer')
  await expect(canonical(page)).toHaveCount(1)
  await page.getByRole('link', { name: 'Check my trades free' }).click()
  await expect(page).toHaveURL('/signin')
  await expect(page).toHaveTitle('Sign in | PolarBear')
  await expect(robots(page)).toHaveAttribute('content', 'noindex')
  await expect(canonical(page)).toHaveCount(0)
})

test('the landing links every guide from its footer and names itself the home address', async ({ page }) => {
  await page.goto('/')
  await expect(canonical(page)).toHaveAttribute('href', 'https://polarbearr.app/')
  await expect(page).toHaveTitle('PolarBear: learn trading on NSE, with every charge counted')
  const footer = page.getByRole('contentinfo').getByRole('navigation', { name: 'Tools and guides' })
  await footer.getByRole('link', { name: 'Paper trading' }).click()
  await expect(page).toHaveURL('/paper-trading')
  await expect(canonical(page)).toHaveAttribute('href', 'https://polarbearr.app/paper-trading')
  await expect(canonical(page), 'the landing took its link with it').toHaveCount(1)
})
