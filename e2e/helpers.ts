import { expect, type Page } from '@playwright/test'

export function watchConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

export async function visit(page: Page, path: string) {
  await page.goto(path)
  const ready = path === '/signin'
    ? page.getByRole('link', { name: 'Continue with Google' })
    : page.getByRole('navigation', { name: 'Main' })
  await expect(ready).toBeVisible()
}

export const ROUTES = ['/', '/markets', '/symbol/RELIANCE', '/orders', '/portfolio', '/predictions', '/predictions/history', '/predictions/RELIANCE', '/strategies', '/research', '/agent', '/trades']

export const disclaimer = (page: Page) => page.getByRole('dialog', { name: 'Before you continue' })

/**
 * Signs in as the demo user, who owns the platform and its agent, or with `guest` as the mock's user who does not,
 * then accepts the day's disclaimer, which every fresh sign-in on the mock is shown, unless `accept` is false.
 * `query` passes the mock's sign-in hooks: `market=open`, `plan=free`, `credits=5`, `brain=asleep`.
 */
export async function signIn(page: Page, { guest = false, accept = true, query = '' } = {}) {
  if (guest) {
    await page.goto('/v0/auth/dev?user=guest')
  } else if (query) {
    await page.goto(`/v0/auth/dev?${query}`)
  } else {
    await page.goto('/signin')
    await page.getByRole('link', { name: 'Continue as demo user' }).click()
  }
  await expect(page).toHaveURL('/')
  if (!accept) return
  await disclaimer(page).getByRole('button', { name: 'I accept' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
}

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
  '--aurora-a-weak': ['rgba(79,227,224,.14)', 'rgba(15,181,178,.12)'],
  '--aurora-b-weak': ['rgba(155,140,255,.14)', 'rgba(107,91,230,.10)'],
  '--scrim': ['rgba(3,5,10,.72)', 'rgba(10,18,32,.32)'],
}
// UI-SPEC 5.3 popover shadow colors as [dark, light].
const SHADOW: [string, string] = ['rgba(0,0,0,.45)', 'rgba(10,18,32,.14)']

export async function openUserMenu(page: Page) {
  await page.getByRole('button', { name: 'User menu' }).click()
}

export async function chooseTheme(page: Page, name: 'Dark' | 'Light' | 'System') {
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

export async function expectTokens(page: Page, theme: 0 | 1) {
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
        // A gradient is a url() reference, not a colour; its stops are checked instead (UI-SPEC D-48).
        for (const prop of ['fill', 'stroke']) {
          const value = style.getPropertyValue(prop)
          if (value !== 'none' && !value.startsWith('url(')) used.push([prop, value])
        }
        if (el instanceof SVGStopElement) used.push(['stop-color', style.getPropertyValue('stop-color')])
      }
      for (const [prop, value] of used) {
        if (!ok.has(value)) out.push(`${el.tagName.toLowerCase()}.${el.getAttribute('class')} ${prop}: ${value}`)
      }
    }
    return out
  }, allowed)
}

export async function expectTheme(page: Page, theme: 0 | 1) {
  // A colour caught halfway through a hover or state transition belongs to neither theme.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished)))
  await expectTokens(page, theme)
  const allowed = await computedColors(page, [...Object.values(TOKENS).map((pair) => pair[theme]), SHADOW[theme]])
  expect(await foreignColors(page, allowed)).toEqual([])
}
