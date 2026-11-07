import { expect, test } from '@playwright/test'
import { MISSING } from '../src/format.ts'
import { chooseTheme, expectTheme, expectTokens, openUserMenu, ROUTES, signIn, visit, watchConsole } from './helpers.ts'

test('E-1 sign in lands on Home in Classic with the PAPER badge', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('banner').getByText('Paper', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
})

test('E-8 every route renders with zero console errors', async ({ page }) => {
  const errors = watchConsole(page)
  await visit(page, '/signin')
  await signIn(page)
  for (const path of ROUTES) await visit(page, path)
  expect(errors).toEqual([])
})

test('E-10 theme switch covers every token', async ({ page }) => {
  await signIn(page)
  for (const [name, theme] of [['Dark', 0], ['Light', 1]] as const) {
    await chooseTheme(page, name)
    await expectTheme(page, theme)
    await openUserMenu(page)
    await expectTheme(page, theme)
    await visit(page, '/predictions/RELIANCE')
    await expectTheme(page, theme)
    await visit(page, '/signin')
    await expectTheme(page, theme)
    await visit(page, '/')
  }
  await chooseTheme(page, 'System')
  for (const [scheme, theme] of [['light', 1], ['dark', 0]] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectTokens(page, theme)
  }
})

test('E-11 no horizontal page scroll at 360, 768, 1280 and 1440 px', async ({ page }) => {
  test.setTimeout(120_000)
  await signIn(page)
  for (const width of [360, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/signin', ...ROUTES]) {
      await visit(page, path)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect.soft(overflow, `${path} at ${width} px`).toBe(0)
    }
  }
})

test('a visitor can look around as a guest, who sees what Live AI trading holds for Pro', async ({ page }) => {
  await visit(page, '/signin')
  await page.getByRole('link', { name: 'Look around as a guest' }).click()
  await expect(page).toHaveURL('/')
  await page.getByRole('dialog', { name: 'Before you continue' }).getByRole('button', { name: 'I accept' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await visit(page, '/live-trading')
  await expect(page.getByRole('region', { name: 'What Pro shows' })).toBeVisible()
})

test("a new guest's account is chosen and remembered even before the stream sends it", async ({ page }) => {
  const errors = watchConsole(page)
  // The engine opens an account made at sign-in only once it is asked for over REST, so the stream starts without it.
  await page.routeWebSocket('**/v0/stream', (ws) => {
    const server = ws.connectToServer()
    server.onMessage((text) => {
      const msg = JSON.parse(String(text))
      if (msg.type === 'snapshot') msg.items = msg.items.filter((item: { type: string }) => item.type !== 'account')
      if (msg.type !== 'account') ws.send(JSON.stringify(msg))
    })
  })
  await page.goto('/v0/auth/dev?guest=1')
  await page.getByRole('dialog', { name: 'Before you continue' }).getByRole('button', { name: 'I accept' }).click()
  await expect(page.getByRole('button', { name: 'Paper account' })).toContainText('Mock account')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pb-account'))).toBe('demo-account')
  expect(errors).toEqual([])
})

test('a remembered account that is gone gives way to the first account', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pb-account', 'someone-elses'))
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Paper account' })).toContainText('Mock account')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pb-account'))).toBe('demo-account')
})

test('an engine without credits shows no credits meter rather than a dash', async ({ page }) => {
  await page.route('**/v0/billing', (route) => route.fulfill({ status: 404, json: { code: 'not_found', message: 'no route' } }))
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Paper account' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Credits/ })).toHaveCount(0)
})

test('the credits meter shows the balance, and a dash while it cannot be read', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('button', { name: /^Credits: [\d,]+\. Open your wallet$/ })).toBeVisible()
  await page.route('**/v0/billing', (route) => route.fulfill({ status: 503, json: { code: 'unavailable', message: 'down' } }))
  await page.reload()
  await expect(page.getByRole('button', { name: `Credits: ${MISSING}. Open your wallet` })).toBeVisible()
})

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/orders')
  await expect(page).toHaveURL('/signin')
})

test('a Google account the engine has not invited sees the invite-only message', async ({ page }) => {
  await visit(page, '/signin')
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL('/signin?error=not_invited')
  await expect(page.getByRole('alert')).toHaveText('PolarBear is invite-only right now.')
})

test('a session that ended says so on sign in', async ({ page }) => {
  await page.goto('/signin?error=session_ended')
  await expect(page.getByRole('alert')).toHaveText('Your session ended. Sign in again.')
})

test('too many new accounts from one network says so on sign in', async ({ page }) => {
  await page.goto('/signin?error=too_many_signups')
  await expect(page.getByRole('alert')).toHaveText('Too many new accounts from this network today. Try again tomorrow.')
})

test('signing out ends the session', async ({ page }) => {
  await signIn(page)
  await openUserMenu(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/signin')
  await page.goto('/orders')
  await expect(page).toHaveURL('/signin')
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your trade pays six charges before it pays you.' })).toBeVisible()
})

test('signing out with an already expired session still lands on sign in', async ({ page }) => {
  await signIn(page)
  await page.route('/v0/auth/session', (route) => route.fulfill({ status: 401, json: { code: 'unauthenticated', message: 'Sign in required.' } }))
  await openUserMenu(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/signin')
})

const PRIMARY = [['Morning Edge', '/predictions'], ['Live AI trading', '/live-trading'], ['Research Desk', '/research'], ['Trade check', '/trades'], ['Home', '/']]
const SECONDARY = [['History', '/predictions/history'], ['Track record', '/track-record'], ['Strategy Builder', '/strategies'], ['Cockpit', '/cockpit'], ['Markets', '/markets'], ['Orders', '/orders'], ['Portfolio', '/portfolio']]

test('the nav reaches every page and marks the active one; a phone keeps five and opens the rest from More', async ({ page }) => {
  await signIn(page)
  const nav = page.getByRole('navigation', { name: 'Main' })
  const phone = (page.viewportSize()?.width ?? 1440) < 768
  for (const [name, path] of [...SECONDARY, ...PRIMARY]) {
    const secondary = SECONDARY.some(([n]) => n === name)
    if (phone && secondary) {
      await nav.getByRole('button', { name: 'More pages' }).click()
      await page.getByRole('dialog', { name: 'More pages' }).getByRole('link', { name, exact: true }).click()
      await expect(page).toHaveURL(path)
      continue
    }
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page).toHaveURL(path)
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
  }
  if (phone) await expect(nav.getByRole('link', { name: 'Markets', exact: true })).toBeHidden()
})

test('unknown paths go home', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await page.goto('/no-such-page')
  await expect(page).toHaveURL('/')
  expect(errors).toEqual([])
})

test('an engine failure while loading the session offers a retry that recovers', async ({ page }) => {
  await signIn(page)
  await page.route('/v0/me', (route) => route.fulfill({ status: 502, body: 'Bad Gateway' }))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Could not load your session.')
  await page.unroute('/v0/me')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
})

test('the market pulse runs under the top bar on every page, and the top bar keeps one status, the feed', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  for (const path of ['/predictions', '/live-trading', '/trades']) {
    await visit(page, path)
    const pulse = page.getByRole('region', { name: 'Market pulse' })
    for (const index of ['NIFTY 50', 'BANK NIFTY', 'SENSEX', 'INDIA VIX']) await expect(pulse.getByRole('link').filter({ hasText: index })).toHaveCount(1)
    await expect(pulse).toContainText(/Closed · opens/)
    await expect(page.getByRole('banner')).not.toContainText(/NIFTY|SENSEX|Closed/)
  }
  if ((page.viewportSize()?.width ?? 0) >= 768) await expect(page.getByRole('banner')).toContainText('Feed idle')
  expect(errors).toEqual([])
})
