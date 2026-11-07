import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const ZERODHA = [
  'symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time',
  'RELIANCE,INE002A01018,2026-10-30,NSE,EQ,EQ,buy,false,10,2850.50,1,1,2026-10-30T09:20:15',
  'RELIANCE,INE002A01018,2026-10-30,NSE,EQ,EQ,sell,false,10,2862.00,2,2,2026-10-30T14:45:02',
].join('\n')
const MISSING_COLUMNS = 'symbol,qty,price\nRELIANCE,10,2850.50\n'
const ROUTE = '/v0/trades/analyse'

const csv = (name: string, text: string | Buffer) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) })
const pick = (page: Page) => page.getByLabel('Drop your tradebook CSV here, or choose a file')

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await visit(page, '/trades')
})

test('E-24 a Zerodha tradebook shows the tiles, findings, P&L by symbol and every trade', async ({ page }) => {
  const errors = watchConsole(page)
  await expect(page.getByText('Your file is read in memory and not stored.')).toBeVisible()
  await expect(page.getByText('CSV tradebooks from Zerodha, Upstox, Angel One, Dhan and Groww work as exported')).toBeVisible()
  await expect(page.getByText('Your report shows here.')).toBeVisible()

  const sent = page.waitForRequest(ROUTE)
  await pick(page).setInputFiles(csv('tradebook-2026-10.csv', ZERODHA))
  expect((await sent).postDataJSON()).toEqual({ name: 'tradebook-2026-10.csv', text: ZERODHA })

  const report = page.getByRole('region', { name: 'Report' })
  await expect(report.getByRole('heading')).toHaveText('tradebook-2026-10.csv')
  await expect(report).toContainText('Zerodha')
  await expect(report).toContainText('01 Oct 2026 to 30 Oct 2026: 140 fills read, 69 round trips, 2 still open.')
  const tiles = report.getByRole('definition')
  await expect(report.getByRole('term')).toHaveText(['Net P&L', 'Charges', 'Win rate', 'Average win', 'Average loss', 'Trades a day'])
  await expect(tiles).toHaveText(['-₹145.88', '₹6,178.18', '102.4% of the profit before charges', '52.2%', '₹732.34', '₹803.34', '3.5'])
  await expect(tiles.first()).toHaveAttribute('data-sign', '-1')
  await expect(report).toContainText("Charges are estimates at standard Indian charges, not your broker's contract notes.")
  await expect(report.getByRole('list', { name: 'Where the money went' }).getByRole('listitem')).toHaveText([
    'Before charges+₹6,032.30', 'Charges-₹6,178.18', 'After charges-₹145.88',
  ])
  await expect(page.locator('main header').first()).toContainText('-₹145.88what the trades in tradebook-2026-10.csv made after ₹6,178.18 of charges.')
  await expect(page.getByRole('region', { name: 'Costly habits' })).toContainText('No costly habit stood out in these trades.')

  const findings = page.getByRole('region', { name: 'Findings' }).getByRole('listitem')
  await expect(findings).toHaveCount(8)
  await expect(findings.first()).toHaveText('WarningCharges took 102% of your profit before charges (₹6,178 of ₹6,032).')
  await expect(findings.filter({ hasText: 'delivery trades made money' })).toContainText('Good')
  await expect(findings.filter({ hasText: 'RELIANCE took 28%' })).toContainText('Info')

  const symbols = page.getByRole('table', { name: 'P&L by symbol' }).getByRole('row')
  await expect(symbols).toHaveCount(13)
  await expect(symbols.nth(1).getByRole('cell')).toHaveText(['AXISBANK', 'Stock', '4', '0.0%', '-₹4,660.54'])
  await expect(symbols.nth(3).getByRole('cell').nth(4)).toHaveAttribute('data-sign', '1')

  const trades = page.getByRole('table', { name: 'Trades' }).getByRole('row')
  await expect(trades).toHaveCount(70)
  await expect(trades.nth(1).getByRole('cell')).toHaveText([
    'ICICIBANK', 'Intraday', 'Long', '98', '30 Oct 2026 11:11:20', '30 Oct 2026 11:41:34', '1,266.85', '1,257.60', '-₹906.50', '₹90.70', '-₹997.20',
  ])
  await expect(page.getByRole('region', { name: 'Trades' })).toContainText('Newest first.')
  await expect(page.getByRole('table', { name: 'Skipped rows' }).getByRole('row').nth(1)).toHaveText('23derivatives are not analysed yet')
  expect(errors).toEqual([])
})

test('E-24 a dropped file is checked like a chosen one', async ({ page }) => {
  const zone = page.locator('label').filter({ hasText: 'Drop your tradebook CSV here' })
  const dropped = await page.evaluateHandle((text) => {
    const data = new DataTransfer()
    data.items.add(new File([text], 'mine.csv', { type: 'text/csv' }))
    return data
  }, 'Symbol,Side,Quantity,Price,Time\nINFY,buy,5,1496,2026-10-30 10:00:00\n')
  await zone.dispatchEvent('dragover', { dataTransfer: dropped })
  await zone.dispatchEvent('drop', { dataTransfer: dropped })
  const report = page.getByRole('region', { name: 'Report' })
  await expect(report.getByRole('heading')).toHaveText('mine.csv')
  await expect(report).toContainText('Columns by name')
})

test("E-24 a file core cannot read shows core's message and a template with the columns it needs", async ({ page }) => {
  await pick(page).setInputFiles(csv('broker.csv', MISSING_COLUMNS))
  const refused = page.getByRole('region', { name: 'Not checked' })
  await expect(refused.getByRole('alert')).toContainText('The file could not be checked')
  await expect(refused.getByRole('alert')).toContainText('the file needs columns for side, quantity, time')
  await expect(page.getByRole('region', { name: 'Report' })).toHaveCount(0)

  const download = page.waitForEvent('download')
  await refused.getByRole('link', { name: 'Download a CSV template' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('trade-check-template.csv')
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\n')
  expect(lines[0]).toBe('symbol,side,quantity,price,time')
  expect(lines).toHaveLength(3)

  await pick(page).setInputFiles(csv('tradebook.csv', ZERODHA))
  await expect(page.getByRole('region', { name: 'Report' })).toBeVisible()
  await expect(refused).toHaveCount(0)
})

test('E-24 a file over 2 MB is refused in the browser and never sent', async ({ page }) => {
  let sent = false
  page.on('request', (r) => (sent ||= r.url().endsWith(ROUTE)))
  await pick(page).setInputFiles(csv('big.csv', Buffer.alloc(2_000_001, 'a')))
  await expect(page.getByRole('alert')).toContainText('This file is over 2 MB. Export a shorter date range and try again.')
  await expect(page.getByRole('link', { name: 'Download a CSV template' })).toBeVisible()
  expect(sent).toBe(false)
})

test('E-24 an unavailable trade check says so and Retry sends the same file again', async ({ page }) => {
  await page.route(ROUTE, (route) => route.fulfill({ status: 503, json: { code: 'core_unavailable', message: 'core is not reachable' } }))
  await pick(page).setInputFiles(csv('tradebook.csv', ZERODHA))
  await expect(page.getByRole('alert')).toContainText('Trade check is not available right now.')
  await expect(page.getByRole('link', { name: 'Download a CSV template' })).toHaveCount(0)
  await page.unroute(ROUTE)
  const sent = page.waitForRequest(ROUTE)
  await page.getByRole('button', { name: 'Retry' }).click()
  expect((await sent).postDataJSON().text).toBe(ZERODHA)
  await expect(page.getByRole('region', { name: 'Report' })).toContainText('tradebook.csv')
})

test('D-51 the sample tradebook gives a report without a file of your own', async ({ page }) => {
  const sent = page.waitForRequest(ROUTE)
  await page.getByRole('button', { name: 'Try a sample tradebook' }).click()
  const body = (await sent).postDataJSON()
  expect(body.name).toBe('sample-tradebook.csv')
  expect(body.text.split('\n')[0]).toBe(ZERODHA.split('\n')[0])
  const report = page.getByRole('region', { name: 'Report' })
  await expect(report.getByRole('heading')).toHaveText('sample-tradebook.csv')
  await expect(report).toContainText('Zerodha')
})

const fno = () => readFile(new URL('../mock/fixtures/tradebook-fno.csv', import.meta.url))

test("E-24 an F&O tradebook on Pro draws the money to what skipping the costly habits would have left, each habit in rupees, and the months", async ({ page }) => {
  const errors = watchConsole(page)
  await pick(page).setInputFiles(csv('fno.csv', await fno()))
  const steps = page.getByRole('list', { name: 'Where the money went' }).getByRole('listitem')
  await expect(steps).toHaveText([
    'Before charges+₹9,388.75', 'Charges-₹3,502.92', 'After charges+₹5,885.83', 'Skip the costly habits+₹13,490.50', 'Without them+₹19,376.33',
  ])
  const habits = page.getByRole('region', { name: 'Costly habits' }).getByRole('listitem')
  await expect(habits).toHaveCount(5)
  await expect(habits.first()).toHaveText('Options bought on their expiry day-₹6,547.35across 7 trades, after chargesWithout them +₹12,433.18')
  const months = page.getByRole('list', { name: 'Months' }).getByRole('listitem')
  await expect(months).toHaveText([/^-₹1,585\.95Aug 2026/, /^-₹3,634\.54Sept? 2026/, /^\+₹11,106\.32Oct 2026/])
  const symbols = page.getByRole('table', { name: 'P&L by symbol' }).getByRole('row')
  await expect(symbols.nth(1).getByRole('cell')).toHaveText(['NIFTY', 'Futures', '2', '100.0%', '+₹18,320.98'])
  const expired = page.getByRole('table', { name: 'Trades' }).getByRole('row').filter({ hasText: 'NIFTY 27 Oct 2026 22600 PE' })
  await expect(expired.getByRole('cell').nth(1)).toHaveText('Overnight')
  await expect(expired.getByRole('cell').nth(5)).toHaveText('27 Oct 2026 15:30:00 expired')
  await expect(page.getByRole('link', { name: /^Pro · / })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('E-24 a free plan sees the habits Pro holds as a lock with their count and total, and no what-if or months', async ({ page }) => {
  await page.context().clearCookies()
  await signIn(page, { query: 'plan=free' })
  await visit(page, '/trades')
  await expect(page.getByText('Up to 2 MB · your first check is free')).toBeVisible()
  await pick(page).setInputFiles(csv('fno.csv', await fno()))
  await expect(page.getByRole('list', { name: 'Where the money went' }).getByRole('listitem')).toHaveCount(3)
  const lock = page.getByRole('link', { name: 'Pro · ₹899 a month: 4 more costly habits found in these trades' })
  await expect(lock).toHaveAttribute('href', '/pricing')
  await expect(page.getByText("Together, your costly habits' trades made -₹13,490.50 after charges.")).toBeVisible()
  await expect(page.getByRole('region', { name: 'Costly habits' })).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Months' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Findings' }).getByRole('listitem')).toHaveCount(4)
})
