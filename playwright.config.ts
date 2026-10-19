import { defineConfig } from '@playwright/test'

const BASE = 'http://localhost:5173'
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }

function theme(value: 'dark' | 'light') {
  return { cookies: [], origins: [{ origin: BASE, localStorage: [{ name: 'pb-theme', value }] }] }
}

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: BASE },
  projects: [
    { name: 'dark-1440', use: { viewport: desktop, storageState: theme('dark') } },
    { name: 'light-1440', use: { viewport: desktop, storageState: theme('light') } },
    { name: 'dark-390', use: { viewport: mobile, storageState: theme('dark') } },
    { name: 'light-390', use: { viewport: mobile, storageState: theme('light') } },
  ],
  webServer: [
    { command: 'npm run mock', url: 'http://127.0.0.1:7400/v0/me', reuseExistingServer: !process.env.CI },
    { command: 'npm run dev', url: BASE, reuseExistingServer: !process.env.CI },
  ],
})
