import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const phone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })

/** The Classic or Cockpit switch: the top bar's on a wide screen, the More sheet's on a phone. */
async function layout(page: Page) {
  if (phone(page)) await nav(page).getByRole('button', { name: 'More pages' }).click()
  return page.getByRole('radiogroup', { name: 'Layout' })
}

/** Chooses a mode; on a phone the sheet closes as it does. */
async function choose(page: Page, name: 'Classic' | 'Cockpit') {
  await (await layout(page)).getByRole('radio', { name }).click()
}

test('Classic is everyone\'s first: / is Home, and every service is one link away from it', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(nav(page).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  await expect((await layout(page)).getByRole('radio', { name: 'Classic' })).toBeChecked()
  if (phone(page)) await page.keyboard.press('Escape')
  const services = page.getByRole('navigation', { name: 'Services' }).getByRole('link')
  await expect(services).toHaveCount(8)
  const hrefs = await services.evaluateAll((links) => links.map((a) => a.getAttribute('href')))
  expect(hrefs).toEqual(['/research', '/strategies', '/trades', '/predictions', '/live-trading', '/predictions/history', '/track-record', '/cockpit'])
  expect(errors).toEqual([])
})

test('choosing Cockpit opens the terminal, / opens it from then on in this browser, and Classic brings Home back', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page, { query: 'market=open' })
  await choose(page, 'Cockpit')
  await expect(page).toHaveURL('/cockpit')
  await expect(page.getByRole('region', { name: 'Watchlist' })).toBeVisible()
  await expect(nav(page).getByRole('link', { name: 'Home' }), 'Cockpit starts at its terminal').toHaveCount(0)

  await page.goto('/')
  await expect(page).toHaveURL('/cockpit')
  await page.goto('/no-such-page')
  await expect(page).toHaveURL('/cockpit')
  await expect((await layout(page)).getByRole('radio', { name: 'Cockpit' })).toBeChecked()
  if (phone(page)) await page.keyboard.press('Escape')

  await choose(page, 'Classic')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('navigation', { name: 'Services' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('pb-mode'))).toBe('classic')
  expect(errors).toEqual([])
})

test('every service stays in both modes\' navigation, and old links keep working', async ({ page }) => {
  await signIn(page)
  const pages = ['/cockpit', '/predictions', '/live-trading', '/predictions/history', '/track-record', '/research', '/strategies', '/trades', '/markets', '/orders', '/portfolio']
  const hrefs = async () => {
    if (phone(page)) await nav(page).getByRole('button', { name: 'More pages' }).click()
    const all = await page.getByRole('link').evaluateAll((links) => links.map((a) => a.getAttribute('href')))
    if (phone(page)) await page.keyboard.press('Escape')
    return all
  }
  for (const href of pages) expect(await hrefs(), `Classic reaches ${href}`).toContain(href)
  await choose(page, 'Cockpit')
  await expect(page).toHaveURL('/cockpit')
  for (const href of pages) expect(await hrefs(), `Cockpit reaches ${href}`).toContain(href)

  await visit(page, '/agent?view=mind')
  await expect(page).toHaveURL('/predictions/in-action?view=mind')
  await visit(page, '/live-trading?view=mind')
  await expect(page).toHaveURL('/predictions/in-action?view=mind')
  await visit(page, '/models')
  await expect(page).toHaveURL('/track-record')
})

test('a browser that refuses storage still switches, for this tab only', async ({ page }) => {
  const errors = watchConsole(page)
  await page.addInitScript(() => {
    Storage.prototype.getItem = function (key: string) {
      if (key === 'pb-mode') throw new Error('storage refused')
      return null
    }
    Storage.prototype.setItem = () => {
      throw new Error('storage refused')
    }
  })
  await signIn(page)
  await choose(page, 'Cockpit')
  await expect(page).toHaveURL('/cockpit')
  await nav(page).getByRole('link', { name: 'Morning Edge' }).first().click()
  await expect(page).toHaveURL('/predictions')
  expect(errors).toEqual([])
})

test('Markets, Orders and Portfolio open on their one number in either mode, with their working area under it', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page, { query: 'market=open' })
  const hero = page.locator('main header').first()
  for (const mode of ['Classic', 'Cockpit'] as const) {
    if (mode === 'Cockpit') await choose(page, 'Cockpit')
    await visit(page, '/markets')
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Markets')
    await expect(hero).toContainText(/[▲▼] [+-]\d+\.\d\d%NIFTY 50 today, at [\d,]+\.\d\d/)
    await expect(hero).toContainText(/\d+ rising, \d+ falling and \d+ unchanged across the \d+ symbols streaming now\./)
    await expect(page.getByRole('region', { name: 'Indices' })).toBeVisible()

    await visit(page, '/orders')
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Orders')
    await expect(hero).toContainText(/^Orders0open orders now, of 0 placed today on Mock account\./)
    await expect(page.getByRole('tab', { name: 'Open' })).toBeVisible()

    await visit(page, '/portfolio')
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Portfolio')
    await expect(hero).toContainText('₹0.00on Mock account since it started with ₹10.00 L of paper money.')
    await expect(page.getByRole('region', { name: 'Accounts' })).toBeVisible()
  }
  expect(errors).toEqual([])
})
