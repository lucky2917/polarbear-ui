import { expect, test, type Page } from '@playwright/test'

const ROUTES = ['/', '/markets', '/symbol/RELIANCE', '/orders', '/portfolio']

// UI-SPEC 5.1 color tokens as [dark, light].
const TOKENS: Record<string, [string, string]> = {
  '--bg': ['#06090F', '#F4F7FB'],
  '--surface-1': ['#0B1018', '#FFFFFF'],
  '--surface-2': ['#111824', '#F8FAFD'],
  '--surface-3': ['#18212F', '#EEF2F8'],
  '--line': ['#1D2738', '#DFE5EE'],
  '--line-strong': ['#2A3649', '#C9D2DF'],
  '--text': ['#E6EDF7', '#0A1220'],
  '--text-muted': ['#93A1B5', '#4F5D72'],
  '--text-dim': ['#5C6A7F', '#7D8A9D'],
  '--up': ['#22C98A', '#0B9D66'],
  '--up-weak': ['rgba(34,201,138,.14)', 'rgba(11,157,102,.12)'],
  '--down': ['#FF5468', '#D7263D'],
  '--down-weak': ['rgba(255,84,104,.14)', 'rgba(215,38,61,.10)'],
  '--warn': ['#F2B544', '#B7791F'],
  '--aurora-a': ['#4FE3E0', '#0FB5B2'],
  '--aurora-b': ['#9B8CFF', '#6B5BE6'],
}
// UI-SPEC 5.3 popover shadow colors as [dark, light].
const SHADOW: [string, string] = ['rgba(0,0,0,.45)', 'rgba(10,18,32,.14)']

function watchConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

async function visit(page: Page, path: string) {
  await page.goto(path)
  const ready = path === '/signin'
    ? page.getByRole('link', { name: 'Continue with Google' })
    : page.getByRole('navigation', { name: 'Main' })
  await expect(ready).toBeVisible()
}

async function signIn(page: Page) {
  await page.goto('/signin')
  await page.getByRole('link', { name: 'Continue as demo user' }).click()
  await expect(page).toHaveURL('/')
}

async function openUserMenu(page: Page) {
  await page.getByRole('button', { name: 'User menu' }).click()
}

async function chooseTheme(page: Page, name: 'Dark' | 'Light' | 'System') {
  await openUserMenu(page)
  await page.getByRole('radio', { name }).check()
  await page.keyboard.press('Escape')
}

// Resolves colors through the browser so '#06090F' and 'rgb(6, 9, 15)' compare equal.
async function computedColors(page: Page, colors: string[]): Promise<string[]> {
  return page.evaluate((colors) => {
    const probe = document.createElement('i')
    document.body.append(probe)
    const out = colors.map((color) => {
      probe.style.color = color
      return getComputedStyle(probe).color
    })
    probe.remove()
    return out
  }, colors)
}

async function expectTokens(page: Page, theme: 0 | 1) {
  const names = Object.keys(TOKENS)
  const actual = await computedColors(page, names.map((name) => `var(${name})`))
  const expected = await computedColors(page, names.map((name) => TOKENS[name][theme]))
  expect(actual).toEqual(expected)
}

async function foreignColors(page: Page, allowed: string[]): Promise<string[]> {
  return page.evaluate((allowed) => {
    const ok = new Set([...allowed, 'rgba(0, 0, 0, 0)'])
    const plain = ['color', 'background-color', 'outline-color',
      'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color']
    const out: string[] = []
    for (const el of document.querySelectorAll('*')) {
      const style = getComputedStyle(el)
      const used = plain.map((prop) => [prop, style.getPropertyValue(prop)])
      for (const prop of ['background-image', 'box-shadow']) {
        for (const color of style.getPropertyValue(prop).match(/rgba?\([^)]*\)/g) ?? []) used.push([prop, color])
      }
      if (el instanceof SVGElement) {
        for (const prop of ['fill', 'stroke']) {
          if (style.getPropertyValue(prop) !== 'none') used.push([prop, style.getPropertyValue(prop)])
        }
      }
      for (const [prop, value] of used) {
        if (!ok.has(value)) out.push(`${el.tagName.toLowerCase()}.${el.getAttribute('class')} ${prop}: ${value}`)
      }
    }
    return out
  }, allowed)
}

async function expectTheme(page: Page, theme: 0 | 1) {
  await expectTokens(page, theme)
  const allowed = await computedColors(page, [...Object.values(TOKENS).map((pair) => pair[theme]), SHADOW[theme]])
  expect(await foreignColors(page, allowed)).toEqual([])
}

test('E-1 sign in lands on Terminal with the PAPER badge', async ({ page }) => {
  await signIn(page)
  await expect(page.getByText('Paper', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Terminal' })).toHaveAttribute('aria-current', 'page')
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

test('signing out ends the session', async ({ page }) => {
  await signIn(page)
  await openUserMenu(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/signin')
  await page.goto('/')
  await expect(page).toHaveURL('/signin')
})

test('signing out with an already expired session still lands on sign in', async ({ page }) => {
  await signIn(page)
  await page.route('/v0/auth/session', (route) => route.fulfill({ status: 401, json: { code: 'unauthenticated', message: 'Sign in required.' } }))
  await openUserMenu(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/signin')
})

test('the nav reaches every page and marks the active one', async ({ page }) => {
  await signIn(page)
  for (const [name, path] of [['Markets', '/markets'], ['Orders', '/orders'], ['Portfolio', '/portfolio'], ['Terminal', '/']]) {
    await page.getByRole('link', { name }).click()
    await expect(page).toHaveURL(path)
    await expect(page.getByRole('link', { name })).toHaveAttribute('aria-current', 'page')
  }
})

test('unknown paths go to Terminal', async ({ page }) => {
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
