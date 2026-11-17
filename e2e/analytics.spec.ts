import { expect, test } from '@playwright/test'
import { signIn, visit, watchConsole } from './helpers.ts'

test('the admin sees the counts, the funnel, every user and the payments, and opens one user in full', async ({ page }) => {
  const errors = watchConsole(page)
  await signIn(page)
  await visit(page, '/analytics')
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible()
  const numbers = page.getByRole('region', { name: 'Numbers' })
  await expect(numbers).toContainText('Sign-ups')
  await expect(numbers).toContainText('₹899 in 7 days')
  await expect(page.getByRole('region', { name: 'Funnel' })).toContainText('Paid')

  const users = page.getByRole('region', { name: /^Users/ })
  await expect(users.getByRole('row')).toHaveCount(5)
  await expect(users.getByRole('row', { name: /Demo User/ })).toContainText('Team')
  await users.getByRole('searchbox', { name: 'Search users' }).fill('arjun')
  await expect(users.getByRole('row')).toHaveCount(2)

  await users.getByRole('button', { name: /Arjun Mehta/ }).click()
  await expect(page).toHaveURL(/\/analytics\?user=u-arjun$/)
  const person = page.getByRole('region', { name: /Arjun Mehta/ })
  await expect(person).toContainText('phone verified')
  await expect(person.getByRole('region', { name: 'Paper accounts' })).toContainText('Main (balanced)')
  await expect(person.getByRole('region', { name: 'Credits by product' })).toContainText('Research Desk question: 12 times')
  await expect(person.getByRole('region', { name: 'Latest paper orders' })).toContainText('RELIANCE')
  await person.getByRole('button', { name: 'Close' }).click()
  await expect(page).toHaveURL(/\/analytics$/)
  await expect(page.getByRole('region', { name: /Arjun Mehta/ })).toHaveCount(0)

  await expect(page.getByRole('region', { name: 'Payments' })).toContainText('Not paid')
  expect(errors).toEqual([])
})

test('anyone who is not an admin is sent home and never sees the page', async ({ page }) => {
  await signIn(page, { guest: true })
  await page.goto('/analytics')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toHaveCount(0)
})
