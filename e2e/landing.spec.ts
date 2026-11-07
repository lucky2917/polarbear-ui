import { expect, test, type Page } from '@playwright/test'
import { expectTheme, watchConsole } from './helpers.ts'

const FORBIDDEN = /Qwen|vLLM|LightGBM|RunPod|Chronos|FinBERT/i
const calculator = (page: Page) => page.getByRole('region', { name: 'What did your last trade really cost?' })

async function open(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your trade pays six charges before it pays you.' })).toBeVisible()
}

/** Brings every section into view once, so reveals and counts have run. */
async function scrollThrough(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < height; y += 400) await page.evaluate((top) => scrollTo(0, top), y)
}

test('E-27 signed out, / is the landing page and its calculator shows the engine\'s answer', async ({ page }) => {
  const errors = watchConsole(page)
  const asked = page.waitForRequest((r) => r.url().includes('/v0/public/charges?buy=50000&sell=50200&qty=100&product=intraday'))
  await open(page)
  await asked
  const calc = calculator(page)
  await expect(calc.getByRole('list', { name: 'Charges by line' }).getByRole('listitem')).toHaveText([
    'Brokerage₹30.06', 'Securities transaction tax₹12.55', 'Exchange charges₹3.07', 'SEBI fee₹0.10', 'Stamp duty₹1.50', 'GST₹5.98',
  ])
  await expect(calc.locator('[data-value]')).toHaveAttribute('data-value', '₹53.26')
  await expect(calc).toContainText('+₹146.74')
  await expect(calc).toContainText('The price must move 0.11% just to cover charges.')
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('E-27 the calculator asks the engine again when a field changes, and shows its refusal', async ({ page }) => {
  await open(page)
  const calc = calculator(page)
  await expect(calc.locator('[data-value]')).toHaveAttribute('data-value', '₹53.26')
  const again = page.waitForRequest((r) => r.url().includes('qty=200&product=delivery'))
  await calc.getByRole('textbox', { name: 'Quantity' }).fill('200')
  await calc.getByRole('radio', { name: 'Delivery' }).check()
  await again
  await expect(calc.locator('[data-value]')).not.toHaveAttribute('data-value', '₹53.26')
  await calc.getByRole('textbox', { name: 'Bought at (₹)' }).fill('2000000')
  await expect(calc.getByRole('alert')).toHaveText('prices must be 1 paise to ₹10,00,000')
})

test('E-27 the number section, pricing and every call to action', async ({ page }) => {
  await open(page)
  await scrollThrough(page)
  const number = page.getByRole('region', { name: 'What one trade costs' })
  await expect(number).toContainText('One ₹50,000 intraday trade costs')
  await expect(number.locator('[data-value]')).toHaveAttribute('data-value', '₹53')
  await expect(number).toContainText('The price has to move 0.11% just to break even.')
  await expect(number.getByRole('list', { name: 'Where the charges go' }).getByRole('listitem')).toHaveCount(7)

  const pricing = page.getByRole('region', { name: 'Pricing' })
  await expect(pricing.getByRole('region', { name: 'Pro', exact: true })).toContainText('₹899 a month')
  await expect(pricing.locator('s'), 'one plan at one price').toHaveCount(0)
  await expect(pricing).not.toContainText(/founding|a year/)
  await expect(pricing.getByRole('region', { name: 'Pro', exact: true })).toContainText('Best value')
  await expect(pricing.getByRole('region', { name: 'Pro', exact: true })).toContainText('1,000 credits each paid month')
  await expect(pricing.getByRole('region', { name: 'Pro', exact: true })).toContainText('Deep thinking: thinks deeper on harder questions')
  await expect(pricing.getByRole('region', { name: 'Pro', exact: true })).toContainText('Live AI trading: our agents trade on paper, every order with its reason')
  await expect(pricing.getByRole('region', { name: 'Credit packs' }).getByRole('listitem')).toHaveText([/₹9960 credits₹1\.65 a credit/, /₹299250 credits₹1\.20 a credit/, /₹599600 credits₹1\.00 a credit/])
  await expect(pricing.getByRole('region', { name: 'Free', exact: true })).toContainText('30 credits, once, to try')
  const closed = pricing.getByRole('button', { name: 'Payments open soon' })
  await expect(closed).toHaveCount(2)
  for (const button of await closed.all()) await expect(button).toBeDisabled()
  await expect(pricing).not.toContainText(/usually|\d+ to \d+ credits|free on Pro|then \d+ credits/)

  for (const name of ['Check my trades free', 'Start free with 30 credits', 'Sign in']) {
    for (const link of await page.getByRole('link', { name }).all()) await expect(link).toHaveAttribute('href', '/signin')
  }
  await page.getByRole('link', { name: 'Start free with 30 credits' }).click()
  await expect(page).toHaveURL('/signin')
})

test('E-27 no model or vendor name, no Buy or Sell on predictions, and every section in both themes', async ({ page }) => {
  await open(page)
  await scrollThrough(page)
  expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN)
  // Wide screens pin one scene at a time and its rail picks the product; phones stack every scene.
  const rail = page.getByRole('button', { name: 'Predictions', exact: true })
  if (await rail.isVisible()) await rail.click()
  const lists = page.getByRole('group', { name: 'Example predictions' })
  await lists.scrollIntoViewIfNeeded()
  await expect(lists).toContainText('Likely leaders')
  await expect(lists).toContainText('Likely laggards')
  expect(await lists.innerText()).not.toMatch(/\b(Buy|Sell)\b/)
  const theme = (await page.evaluate(() => localStorage.getItem('pb-theme'))) === 'light' ? 1 : 0
  await expectTheme(page, theme)
})

test('E-27 no horizontal scroll at 360, 768, 1280 and 1440 px', async ({ page }) => {
  await open(page)
  for (const width of [360, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await scrollThrough(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect.soft(overflow, `at ${width} px`).toBe(0)
  }
})

test('E-27 with reduced motion every scene and number shows its final state and nothing keeps moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await expect(page.getByText('Does not work: it loses money after charges.')).toBeVisible()
  await expect(page.getByText('Every figure checked')).toBeVisible()
  await expect(page.getByText('Charges took 102% of your profit before charges (₹6,178 of ₹6,032).')).toBeVisible()
  await page.getByRole('region', { name: 'What one trade costs' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('region', { name: 'What one trade costs' }).locator('[aria-hidden="true"]').first()).toHaveText('₹53')
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  expect(running).toBe(0)
})

test('Polar idles in the hero and its eyes follow the pointer', async ({ page }) => {
  await open(page)
  const polar = page.getByRole('img', { name: "Polar, PolarBear's AI" })
  await expect(polar).toHaveAttribute('data-state', 'idle')
  const box = (await polar.boundingBox())!
  await page.mouse.move(Math.max(0, box.x - 300), box.y + box.height / 2)
  await expect.poll(() => polar.evaluate((el) => Number((el as SVGElement).style.getPropertyValue('--look-x')))).toBeLessThan(0)
})

/** Brings the Research Desk scene on screen: picked on the wide screen's rail, scrolled to on a phone. */
async function showResearch(page: Page) {
  const stop = page.getByRole('button', { name: 'Research Desk', exact: true })
  if (await stop.isVisible()) await stop.click()
  await page.getByText('Ask about any NSE stock. Get only checked figures.').scrollIntoViewIfNeeded()
}

test('E-27 the Research Desk example is whole and true, and no product names what it costs in credits', async ({ page }) => {
  const errors = watchConsole(page)
  await open(page)
  await showResearch(page)
  await expect(page.getByText('Questions use credits')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/usually|\d+ to \d+ credits|credits a question|then \d+ credits/)
  const answer = page.getByText(/^RELIANCE fell 25\.82% this year/)
  await expect(answer).toHaveText('RELIANCE fell 25.82% this year, from ₹1,570.40 at the end of 2025 to ₹1,164.90 at the close on 30 Oct 2026.')
  const spark = page.getByRole('img', { name: 'RELIANCE close, 2026' })
  await expect(spark).toBeVisible()
  const box = (await spark.boundingBox())!
  expect(box.width / box.height, 'the sparkline keeps its 5:1 shape').toBeCloseTo(5, 1)
  expect(box.width).toBeLessThanOrEqual(360)
  expect(errors).toEqual([])
})

test('E-27 without the plans, pricing says it is being updated and the Research Desk still says it uses credits', async ({ page }) => {
  await page.route('**/v0/public/plans', (route) => route.fulfill({ status: 503, json: { code: 'unavailable', message: 'down' } }))
  await open(page)
  const pricing = page.getByRole('region', { name: 'Pricing' })
  await pricing.scrollIntoViewIfNeeded()
  await expect(pricing).toContainText('Plans are being updated. Check back shortly.')
  await expect(pricing).not.toContainText(/Sign in|₹|credits? a/)
  await showResearch(page)
  await expect(page.getByText('Questions use credits')).toBeVisible()
})

/** Characters of text a visitor can read between the fixed nav and the bottom of the screen. */
function readableText(): number {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let chars = 0
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? ''
    if (text === '' || !node.parentElement) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const box = range.getBoundingClientRect()
    if (box.width === 0 || box.bottom < 56 || box.top > innerHeight) continue
    let opacity = 1
    for (let el: Element | null = node.parentElement; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity)
    if (opacity >= 0.5) chars += text.length
  }
  return chars
}

test('E-27 every screen of scrolling shows something, and the pinned tour adds no empty stretches', async ({ page }) => {
  await open(page)
  const screen = await page.evaluate(() => innerHeight)
  const height = () => page.evaluate(() => document.documentElement.scrollHeight)
  // The page grows as the engine's figures and plans arrive, so its end is read again each screen.
  for (let y = 0; y < (await height()); y += screen) {
    await page.evaluate((top) => scrollTo(0, top), y)
    await expect.poll(() => page.evaluate(readableText), { message: `the screen at ${y} px` }).toBeGreaterThan(40)
  }
  // It was 9.6 screens at 1440 x 900 when the pinned tour took 0.9 of a screen a product.
  if (await page.getByRole('list', { name: 'Products' }).isVisible()) expect((await height()) / screen, 'screens of scrolling').toBeLessThan(8.5)
})
