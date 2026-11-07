import { expect, test, type Page } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

const ANSWER = 'RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30'
const question = (page: Page) => page.getByRole('textbox', { name: 'Your question' })

async function ask(page: Page, text: string) {
  await question(page).fill(text)
  await page.getByRole('button', { name: 'Ask' }).click()
}

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await visit(page, '/research')
})

test('E-21 a question blocks a second ask, then shows the checked answer, its chart and sources', async ({ page }) => {
  const errors = watchConsole(page)
  await expect(page.getByText('The desk never predicts prices, and it says so when the data cannot answer.')).toBeVisible()
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('/v0/ask', async (route) => {
    await held
    await route.continue()
  })
  await ask(page, 'How did RELIANCE do this year?')
  await expect(page.getByRole('button', { name: 'Studying' })).toBeDisabled()
  await expect(page.getByText('Studying the data to answer your question. This can take up to five minutes.')).toBeVisible()
  release()

  const reply = page.getByRole('article')
  await expect(reply).toContainText('How did RELIANCE do this year?')
  await expect(reply).toContainText(ANSWER)
  await expect(page.getByRole('img', { name: 'RELIANCE close, Rs' })).toBeVisible()
  const sources = reply.getByRole('region', { name: 'Sources' }).getByRole('listitem')
  await expect(sources).toHaveCount(1)
  await expect(sources).toContainText('Symbol history')
  await expect(sources).toContainText('NSE bhavcopy (official end of day)')
  await expect(sources).toContainText('01 Jan 2026 to 30 Oct 2026')
  await expect(reply).toContainText('Data through 30 Oct 2026')
  await expect(page.getByRole('button', { name: 'Ask' })).toBeEnabled()
  expect(errors).toEqual([])
})

test('E-21 a declined answer shows the reason and its sources, newest first above the last answer', async ({ page }) => {
  await ask(page, 'How did RELIANCE do this year?')
  await expect(page.getByRole('article')).toHaveCount(1)
  await ask(page, 'Predict RELIANCE for next week')
  const replies = page.getByRole('article')
  await expect(replies).toHaveCount(2)
  const declined = replies.first()
  await expect(declined).toContainText('Predict RELIANCE for next week')
  await expect(declined).toContainText('No answer shown')
  await expect(declined).toContainText('I could not verify every figure, so I am not showing the answer: numbers not in the data: 25%.')
  await expect(declined).toContainText('The desk never shows a figure it could not check against the data.')
  await expect(declined.getByRole('region', { name: 'Sources' })).toContainText('Symbol history')
  await expect(declined.getByRole('img')).toHaveCount(0)
  await expect(replies.nth(1)).toContainText(ANSWER)
})

test('E-21 a busy research brain says so and Retry asks the same question again', async ({ page }) => {
  await page.route('/v0/ask', (route) =>
    route.fulfill({ status: 503, json: { code: 'core_busy', message: 'another question is being answered; try again in a few seconds' } }),
  )
  await ask(page, 'How did RELIANCE do this year?')
  await expect(page.getByRole('alert')).toContainText('The research brain is busy with another request. Try again in a minute.')
  await page.unroute('/v0/ask')
  await question(page).fill('')
  const retried = page.waitForRequest('/v0/ask')
  await page.getByRole('button', { name: 'Retry' }).click()
  expect((await retried).postDataJSON()).toEqual({ question: 'How did RELIANCE do this year?', thinking: false })
  await expect(page.getByRole('article')).toContainText(ANSWER)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('E-21 the answer writes itself under the sources it came from, and the board keeps every step', async ({ page }) => {
  await ask(page, 'How did RELIANCE do this year?')
  const reply = page.getByRole('article')
  await expect(reply).toContainText(ANSWER)
  const board = reply.getByRole('region', { name: 'Live log' })
  await expect(board.getByRole('listitem').filter({ hasText: 'Looking up daily prices for RELIANCE' })).toContainText('204 sessions, 1 Jan to 30 Oct 2026')
  const above = await reply.evaluate((article) => {
    const sources = article.querySelector('[aria-label="Sources"]')!
    const answer = [...article.querySelectorAll('p')].find((p) => p.textContent?.startsWith('RELIANCE fell'))!
    return Boolean(sources.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(above, 'the sources come before the answer').toBe(true)
})

test('E-21 a suggested question fills the box and asks nothing until Ask', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => r.url().endsWith('/v0/ask') && asked.push(r.url()))
  const tries = page.getByRole('group', { name: 'Try this question' }).getByRole('button')
  await expect(tries).toHaveCount(3)
  await tries.first().click()
  await expect(question(page)).toHaveValue('How did RELIANCE do this year?')
  await expect(question(page)).toBeFocused()
  expect(asked).toEqual([])
})

test("E-21 a free plan's first question thinks deeply once, then deep thinking is Pro's", async ({ page }) => {
  await signIn(page, { guest: true })
  await visit(page, '/research')
  const deep = page.getByRole('switch', { name: /Deep thinking/ })
  await expect(deep).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('Your first question thinks deeply, once. After that, deep thinking is part of Pro.')).toBeVisible()
  const first = page.waitForRequest('/v0/ask')
  await ask(page, 'How did RELIANCE do this year?')
  expect((await first).postDataJSON()).toEqual({ question: 'How did RELIANCE do this year?', thinking: true })
  await expect(page.getByRole('article')).toContainText(ANSWER, { timeout: 20_000 })
  await expect(deep).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByText('Your first question thinks deeply, once.', { exact: false })).toHaveCount(0)
  await deep.click()
  await expect(page.getByRole('dialog', { name: 'Deep thinking is part of Pro.' })).toBeVisible()
})
