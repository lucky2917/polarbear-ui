import { defineConfig } from '@playwright/test'

// UI-SPEC D-14: trading flows and latency run against a real engine in sim mode, started
// separately (polarbear-engine README: PB_FEEDS=sim with PB_DEV_SIGNIN). They share one
// account, so they run one at a time. The production build is served, so latency is measured
// on what people run, not on React's slower development mode.
const BASE = 'http://localhost:5199'
const ENGINE = process.env.PB_ENGINE_URL ?? 'http://127.0.0.1:7300'

export default defineConfig({
  testDir: 'e2e-engine',
  workers: 1,
  timeout: 120_000,
  use: { baseURL: BASE, viewport: { width: 1440, height: 900 } },
  webServer: {
    command: `npx vite build && VITE_ENGINE_URL=${ENGINE} npx vite preview --port 5199 --strictPort`,
    url: BASE,
    reuseExistingServer: true,
  },
})
