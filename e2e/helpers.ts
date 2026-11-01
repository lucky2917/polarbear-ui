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

export const ROUTES = ['/', '/markets', '/symbol/RELIANCE', '/orders', '/portfolio', '/predictions', '/predictions/RELIANCE', '/strategies', '/research', '/agent', '/trades']

export const disclaimer = (page: Page) => page.getByRole('dialog', { name: 'Before you continue' })

/**
 * Signs in as the demo user, who owns the platform and its agent, or with `guest` as the mock's user who does not,
 * then accepts the day's disclaimer, which every fresh sign-in on the mock is shown, unless `accept` is false.
 */
export async function signIn(page: Page, { guest = false, accept = true } = {}) {
  if (guest) {
    await page.goto('/v0/auth/dev?user=guest')
  } else {
    await page.goto('/signin')
    await page.getByRole('link', { name: 'Continue as demo user' }).click()
  }
  await expect(page).toHaveURL('/')
  if (!accept) return
  await disclaimer(page).getByRole('button', { name: 'I accept' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
}
