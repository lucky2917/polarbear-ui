import { expect, test } from 'vitest'
import { ApiError } from '../data/api.ts'
import { dayFailure, istClock, sizeLabel } from './describe.ts'

test('names the three sizes the agent trades at and shows any other as a percent', () => {
  expect(sizeLabel(1)).toBe('Full')
  expect(sizeLabel(0.5)).toBe('Half')
  expect(sizeLabel(0)).toBe('Stopped')
  expect(sizeLabel(0.25)).toBe('25%')
})

test("reads core's times in IST, with or without an offset, and keeps text it cannot read", () => {
  expect(istClock('2026-10-30T11:02:00+05:30')).toBe('11:02:00')
  expect(istClock('2026-10-30T11:02:00.123456+05:30')).toBe('11:02:00')
  expect(istClock('2026-10-30T05:32:00Z')).toBe('11:02:00')
  expect(istClock('2026-10-30T11:02:00')).toBe('11:02:00')
  expect(istClock('soon')).toBe('soon')
})

test("says why a session's journal is not shown", () => {
  expect(dayFailure(new ApiError(404, { code: 'not_found', message: 'core has not written this yet' }))).toBe(
    'The agent wrote no journal for this session.',
  )
  expect(dayFailure(new ApiError(503, { code: 'core_unavailable', message: "core's file could not be read" }))).toBe(
    "This session's journal could not be read.",
  )
  expect(dayFailure(new ApiError(500, { code: 'internal', message: 'x' }))).toBe('The engine could not answer. Try again.')
  expect(dayFailure(new TypeError('fetch failed'))).toBe('Could not reach the engine.')
})
