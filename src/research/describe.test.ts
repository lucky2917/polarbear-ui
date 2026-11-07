import { expect, test } from 'vitest'
import { linkParts, readableTool, runOutcome, sourceDays, webLink } from './describe.ts'

const source = { tool: 'compare', source: 'NSE bhavcopy (official end of day)' }

test("reads core's tool names as words", () => {
  expect(readableTool('symbol_history')).toBe('Symbol history')
  expect(readableTool('morning_edge')).toBe('Morning edge')
  expect(readableTool('compare')).toBe('Compare')
  expect(readableTool('')).toBe('')
})

test('shows the sessions a source covers, one session once, and nothing when core sent none', () => {
  expect(sourceDays({ ...source, from: '2026-01-01', to: '2026-10-30' })).toBe('01 Jan 2026 to 30 Oct 2026')
  expect(sourceDays({ ...source, from: '2026-10-30', to: '2026-10-30' })).toBe('30 Oct 2026')
  expect(sourceDays({ ...source, from: '2026-10-30' })).toBe('30 Oct 2026')
  expect(sourceDays({ ...source, to: '2026-10-30' })).toBe('30 Oct 2026')
  expect(sourceDays(source)).toBeUndefined()
})

test("a run's outcome: a checked answer nods, a short check or a decline is unsure, and a pause or failure says so", () => {
  const reply = { sources: [], charts: [], dataThrough: '2026-10-30' }
  const log = (passed: number) => ({ startedT: 0, steps: [], checks: [{ label: 'Checking every figure', passed, total: 4 }] })
  expect(runOutcome({ state: 'running' })).toBeUndefined()
  expect(runOutcome({ state: 'done', log: log(4), result: { ...reply, answer: 'RELIANCE fell' } })).toBe('found')
  expect(runOutcome({ state: 'done', log: log(3), result: { ...reply, answer: 'RELIANCE fell' } })).toBe('unsure')
  expect(runOutcome({ state: 'done', log: log(4), result: { ...reply, declined: 'not in the data' } })).toBe('unsure')
  expect(runOutcome({ state: 'paused', resume: 'r1' })).toBe('paused')
  expect(runOutcome({ state: 'failed', failed: { reason: 'refused' } })).toBe('error')
})

test('splits an answer into words and the web links in it, leaving sentence punctuation outside a link', () => {
  expect(linkParts('Mint reported it (https://www.livemint.com/a?id=1). Then https://x.in/b, done')).toEqual([
    { text: 'Mint reported it (' },
    { text: 'https://www.livemint.com/a?id=1', href: 'https://www.livemint.com/a?id=1' },
    { text: '). Then ' },
    { text: 'https://x.in/b', href: 'https://x.in/b' },
    { text: ', done' },
  ])
  expect(linkParts('No links, and javascript:alert(1) is only text.')).toEqual([{ text: 'No links, and javascript:alert(1) is only text.' }])
  expect(linkParts('')).toEqual([])
})

test('opens only plain http and https links, never a script, a user name or a backslash trick', () => {
  expect(webLink('https://www.livemint.com/a?id=1')).toEqual({ href: 'https://www.livemint.com/a?id=1', site: 'livemint.com' })
  expect(webLink('javascript:alert(1)')).toBeUndefined()
  expect(webLink('https://user:pw@evil.example/a')).toBeUndefined()
  expect(webLink('https://evil.example\\@livemint.com/a')).toBeUndefined()
  expect(webLink('not a link')).toBeUndefined()
  expect(webLink(undefined)).toBeUndefined()
  expect(linkParts('see https://user:pw@evil.example/a now')).toEqual([{ text: 'see https://user:pw@evil.example/a now' }])
})
