// UI-SPEC 12 latency budgets, measured in a real browser against the running engine: how long a
// tick takes from arriving on the socket to its new price in the page (P-3), engine receipt to
// browser receipt, an order click to its fill on screen, first paint (P-4), and long frames
// with 500 symbols streaming (P-2). Results go to test-results/latency.json.

import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { Page as Paged, SymbolInfo, Watchlist } from '../src/data/contract.ts'
import { api, freshAccount, signIn, ticket } from './helpers.ts'

const SAMPLE_MS = 20_000
const ORDERS = 10
const results: Record<string, unknown> = {}

function quantiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  return { samples: sorted.length, p50: at(0.5), p90: at(0.9), p99: at(0.99), max: sorted.at(-1) }
}

/** Records when each quote arrives on the socket, before the app's own handler runs. */
async function recordArrivals(page: Page) {
  await page.addInitScript(() => {
    const arrivals: { t: number; wall: number; symbol: string; ltp: number; engineT: number }[] = []
    Object.assign(window, { __arrivals: arrivals })
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols)
        this.addEventListener('message', (event) => {
          const t = performance.now()
          const wall = Date.now()
          const text = String(event.data)
          if (!text.startsWith('{"type":"quote"')) return
          const q = JSON.parse(text)
          arrivals.push({ t, wall, symbol: q.symbol, ltp: q.ltp, engineT: q.engineT })
        })
      }
    }
  })
}

test.beforeEach(async ({ page }) => {
  await recordArrivals(page)
  await signIn(page)
})

test('P-3 tick to price on screen, and engine to browser', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Watchlist' }).getByRole('listitem').first()).toBeVisible()
  const samples = await page.evaluate(async (ms) => {
    const shown: { symbol: string; text: string; t: number; frame: number }[] = []
    const rows = document.querySelector('[aria-label="Watchlist"] > ul')!
    const observer = new MutationObserver((mutations) => {
      const t = performance.now()
      for (const m of mutations) {
        const cell = (m.target.nodeType === 3 ? m.target.parentElement : (m.target as Element))?.closest('li')
        const symbol = cell?.querySelector('button span')?.textContent
        const ltp = cell?.querySelector('button + span')?.childNodes[0]?.textContent
        if (!symbol || !ltp) continue
        const entry = { symbol, text: ltp, t, frame: t }
        shown.push(entry)
        requestAnimationFrame((frame) => (entry.frame = frame))
      }
    })
    observer.observe(rows, { subtree: true, characterData: true, childList: true })
    await new Promise((r) => setTimeout(r, ms))
    observer.disconnect()
    const arrivals = (window as unknown as { __arrivals: { t: number; wall: number; symbol: string; ltp: number; engineT: number }[] }).__arrivals
    const price = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const toScreen: number[] = []
    const toFrame: number[] = []
    for (const s of shown) {
      const match = arrivals.filter((a) => a.symbol === s.symbol && a.t <= s.t && price.format(a.ltp / 100) === s.text).at(-1)
      if (!match) continue
      toScreen.push(s.t - match.t)
      toFrame.push(s.frame - match.t)
    }
    const engineToBrowser = arrivals.map((a) => a.wall - a.engineT)
    return { toScreen, toFrame, engineToBrowser, quotes: arrivals.length }
  }, SAMPLE_MS)
  results.tickToScreenMs = quantiles(samples.toScreen)
  results.tickToNextFrameMs = quantiles(samples.toFrame)
  results.engineToBrowserMs = quantiles(samples.engineToBrowser)
  results.quotesPerSecond = samples.quotes / (SAMPLE_MS / 1000)
  expect(samples.toScreen.length).toBeGreaterThan(20)
})

test('order click to fill on screen', async ({ page }) => {
  await freshAccount(page)
  await page.goto('/?s=ITC')
  const toToast: number[] = []
  const toFilled: number[] = []
  for (let i = 0; i < ORDERS; i++) {
    const side = i % 2 === 0 ? 'Buy' : 'Sell'
    await ticket(page).getByRole('radio', { name: side }).check()
    const submit = ticket(page).getByRole('button', { name: new RegExp(`^${side} 1 ITC`) })
    await expect(submit).toBeEnabled()
    const timing = await page.evaluate(async (name) => {
      const button = [...document.querySelectorAll('form[aria-label="Order ticket"] button[type="submit"]')].find((b) => b.textContent?.startsWith(name)) as HTMLButtonElement
      const filledBefore = document.querySelectorAll('table[aria-label="Orders"] [data-status="filled"]').length
      // Earlier toasts stay up for 4 s; only a new one counts.
      const toastsBefore = new Set([...document.querySelectorAll('[role="status"] p')].map((p) => p.textContent))
      return new Promise<{ toast: number; filled: number }>((resolve) => {
        const start = performance.now()
        const seen: { toast?: number; filled?: number } = {}
        const observer = new MutationObserver(() => {
          const now = performance.now()
          if (seen.toast === undefined && [...document.querySelectorAll('[role="status"] p')].some((p) => p.textContent?.startsWith('Order placed') && !toastsBefore.has(p.textContent))) seen.toast = now - start
          if (seen.filled === undefined && document.querySelectorAll('table[aria-label="Orders"] [data-status="filled"]').length > filledBefore) seen.filled = now - start
          if (seen.toast !== undefined && seen.filled !== undefined) {
            observer.disconnect()
            resolve(seen as { toast: number; filled: number })
          }
        })
        observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
        button.click()
      })
    }, `${side} 1 ITC`)
    toToast.push(timing.toast)
    toFilled.push(timing.filled)
    await page.waitForTimeout(300)
  }
  results.orderClickToPlacedMs = quantiles(toToast)
  results.orderClickToFilledOnScreenMs = quantiles(toFilled)
})

test('P-4 first paint of the Terminal', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Watchlist' }).getByRole('listitem').first()).toBeVisible()
  const timing = await page.evaluate(
    () =>
      new Promise<{ lcp: number; fcp: number; domContentLoaded: number }>((resolve) => {
        new PerformanceObserver((list) => {
          const lcp = list.getEntries().at(-1)!.startTime
          const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
          const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
          resolve({ lcp, fcp, domContentLoaded: nav.domContentLoadedEventEnd })
        }).observe({ type: 'largest-contentful-paint', buffered: true })
      }),
  )
  results.firstPaintMs = timing
  expect(timing.lcp).toBeLessThan(1_500)
})

test('P-2 frames with 500 symbols streaming', async ({ page }) => {
  const { lists: before } = await api<{ lists: Watchlist[] }>(page, 'GET', '/v0/watchlists')
  const symbols = new Set<string>()
  for (const q of 'ABCDEFGHIJKLMNOPRSTUVW') {
    const found = await api<Paged<SymbolInfo>>(page, 'GET', `/v0/symbols?q=${q}`)
    found.items.forEach((i) => symbols.add(i.symbol))
  }
  const all = [...symbols].slice(0, 500)
  const lists = Array.from({ length: Math.ceil(all.length / 50) }, (_, i) => ({ name: `Load ${i + 1}`, symbols: all.slice(i * 50, i * 50 + 50) }))
  await api(page, 'PUT', '/v0/watchlists', { lists })
  try {
    await page.goto('/')
    await expect(page.getByRole('region', { name: 'Watchlist' }).getByRole('listitem').first()).toBeVisible()
    await page.waitForTimeout(2_000)
    const frames = await page.evaluate(
      (ms) =>
        new Promise<number[]>((resolve) => {
          const gaps: number[] = []
          let last = performance.now()
          const end = last + ms
          const step = (now: number) => {
            gaps.push(now - last)
            last = now
            if (now < end) requestAnimationFrame(step)
            else resolve(gaps)
          }
          requestAnimationFrame(step)
        }),
      SAMPLE_MS,
    )
    results.loadTest = {
      symbolsSubscribed: all.length,
      frames: frames.length,
      framesOver32Ms: frames.filter((g) => g > 32).length,
      frameMs: quantiles(frames),
    }
  } finally {
    await api(page, 'PUT', '/v0/watchlists', { lists: before })
  }
})

test.afterAll(() => {
  mkdirSync('test-results', { recursive: true })
  writeFileSync('test-results/latency.json', JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
})
