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

export async function signIn(page: Page) {
  await page.goto('/signin')
  await page.getByRole('link', { name: 'Continue as demo user' }).click()
  await expect(page).toHaveURL('/')
}
