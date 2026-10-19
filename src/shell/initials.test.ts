import { expect, test } from 'vitest'
import { initials } from './initials.ts'

test('takes the first letters of the first and last names', () => {
  expect(initials('Gandreddi Ravi Sankar')).toBe('GS')
})

test('uses one letter for a single name', () => {
  expect(initials('ravi')).toBe('R')
})

test('shows the missing-value glyph for a blank name', () => {
  expect(initials('  ')).toBe('—')
})
