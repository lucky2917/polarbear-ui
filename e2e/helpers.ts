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

export const ROUTES = ['/', '/cockpit', '/markets', '/symbol/RELIANCE', '/orders', '/portfolio', '/predictions', '/predictions/history', '/predictions/RELIANCE', '/predictions/in-action', '/strategies', '/research', '/live-trading', '/trades']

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

// UI-SPEC 5.1 steady color tokens as [dark, light].
const TOKENS: Record<string, [string, string]> = {
  '--bg': ['#0B0F1C', '#F4F6FA'],
  '--surface-1': ['#11162A', '#FFFFFF'],
  '--surface-2': ['#161C33', '#F8F9FC'],
  '--surface-3': ['#1E2541', '#EDF0F6'],
  '--line': ['#222A46', '#E1E5EE'],
  '--line-strong': ['#313B5E', '#C9D0DE'],
  '--text': ['#E8ECF6', '#141A2E'],
  '--text-muted': ['#9AA4BF', '#4D5873'],
  '--text-dim': ['#67718F', '#7D87A0'],
  '--up': ['#3CC48F', '#0E9468'],
  '--up-weak': ['rgba(60,196,143,.14)', 'rgba(14,148,104,.12)'],
  '--down': ['#EE6470', '#D13447'],
  '--down-weak': ['rgba(238,100,112,.14)', 'rgba(209,52,71,.10)'],
  '--warn': ['#E9A23B', '#A86A12'],
  '--warn-weak': ['rgba(233,162,59,.12)', 'rgba(168,106,18,.10)'],
  '--scrim': ['rgba(4,6,14,.72)', 'rgba(16,22,40,.32)'],
}

// D-98: the accent pair of each part of the trading day as [dark, light], each `r, g, b` for both stops, and the
// strength of its glow. The accent tokens are worked out from them the way tokens.css does.
const ACCENTS: Record<string, [[string, string, number], [string, string, number]]> = {
  session: [['92, 207, 192', '168, 152, 240', 0.3], ['13, 138, 126', '106, 85, 216', 0.2]],
  dawn: [['243, 176, 98', '240, 138, 126', 0.3], ['176, 104, 14', '196, 82, 70', 0.2]],
  dusk: [['168, 152, 240', '111, 168, 240', 0.3], ['106, 85, 216', '44, 110, 196', 0.2]],
  closed: [['147, 163, 201', '168, 152, 240', 0.22], ['84, 99, 140', '106, 85, 216', 0.16]],
}

function accentTokens(tone: string, theme: 0 | 1): Record<string, string> {
  const [a, b, glow] = ACCENTS[tone][theme]
  const weak = theme === 0 ? 0.16 : 0.12
  return {
    '--aurora-a': `rgb(${a})`,
    '--aurora-b': `rgb(${b})`,
    '--aurora-a-weak': `rgba(${a}, ${weak})`,
    '--aurora-b-weak': `rgba(${b}, ${weak})`,
    '--accent-glow': `rgba(${a}, ${glow})`,
    '--accent-glow-b': `rgba(${b}, ${glow})`,
    '--accent-line': `rgba(${a}, 0.42)`,
    '--accent-wash': `rgba(${a}, 0.08)`,
  }
}

/** Every colour token as the page should have it now: the steady ones for the theme, the accent for the trading day. */
async function expectedTokens(page: Page, theme: 0 | 1): Promise<Record<string, string>> {
  const tone = await page.evaluate(() => document.documentElement.dataset.session ?? 'session')
  return { ...Object.fromEntries(Object.entries(TOKENS).map(([name, pair]) => [name, pair[theme]])), ...accentTokens(tone, theme) }
}

// UI-SPEC 5.3 popover shadow colors as [dark, light].
const SHADOW: [string, string] = ['rgba(2,4,12,.5)', 'rgba(16,22,40,.12)']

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

/** The tokens that differ from what the theme and the trading day's accent say they should be. */
async function wrongTokens(page: Page, theme: 0 | 1): Promise<string[]> {
  const tokens = await expectedTokens(page, theme)
  const names = Object.keys(tokens)
  const actual = await computedColors(page, names.map((name) => `var(${name})`))
  const expected = await computedColors(page, names.map((name) => tokens[name]))
  return names.flatMap((name, i) => (actual[i] === expected[i] ? [] : [`${name}: ${actual[i]} for ${expected[i]}`]))
}

export async function expectTokens(page: Page, theme: 0 | 1) {
  // The accent follows the engine's session phase, which can land from the stream between two reads.
  await expect.poll(() => wrongTokens(page, theme)).toEqual([])
}

/**
 * Every colour on the page that no token gives. The allowed colours are picked by the trading day's accent and resolved
 * in the same task as the page is read, so a session message landing in between cannot set the two apart.
 * A colour caught halfway through a transition belongs to neither theme, and a live page (the Senior Trader's map) can
 * start one at any moment, so the page is read in the same task that saw none running.
 */
async function foreignColors(page: Page, allowedByTone: Record<string, string[]>): Promise<string[]> {
  return page.evaluate(async (allowedByTone) => {
    const transitions = () => document.getAnimations().filter((a) => a instanceof CSSTransition)
    // allSettled: a transition replaced by a newer one rejects its finished promise.
    for (let running = transitions(); running.length; running = transitions()) await Promise.allSettled(running.map((a) => a.finished))
    const probe = document.createElement('i')
    document.body.append(probe)
    const allowed = allowedByTone[document.documentElement.dataset.session ?? 'session'].map((color) => {
      probe.style.color = color
      return getComputedStyle(probe).color
    })
    probe.remove()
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
  }, allowedByTone)
}

export async function expectTheme(page: Page, theme: 0 | 1) {
  // Signed in, the accent changes once the engine's session phase arrives (D-98), and its colours transition then.
  if (await page.getByRole('navigation', { name: 'Main' }).count()) await page.waitForFunction(() => document.documentElement.dataset.session !== undefined)
  await expectTokens(page, theme)
  const steady = Object.values(TOKENS).map((pair) => pair[theme])
  const allowedByTone = Object.fromEntries(Object.keys(ACCENTS).map((tone) => [tone, [...steady, ...Object.values(accentTokens(tone, theme)), SHADOW[theme]]]))
  expect(await foreignColors(page, allowedByTone)).toEqual([])
}
