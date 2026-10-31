import { expect, test } from 'vitest'
import { readableTool, sourceDays } from './describe.ts'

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
