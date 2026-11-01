import { describe, expect, test } from 'vitest'
import { brainText } from './brain.ts'
import { countdown, sessionClock } from './clock.ts'

const at = (iso: string) => Date.parse(iso)

describe('the session clock (UI-SPEC 7.2a)', () => {
  test('counts down to the next change, with seconds only in the last hour', () => {
    expect(countdown((2 * 60 + 14) * 60_000 + 30_000)).toBe('2h 14m')
    expect(countdown(4 * 60_000 + 10_000)).toBe('4m 10s')
    expect(countdown(-5_000)).toBe('0m 0s')
  })

  test('reads each phase from the engine, not the browser clock', () => {
    const now = at('2026-11-02T07:46:00Z')
    expect(sessionClock('open', at('2026-11-02T10:00:00Z'), now)).toBe('Open · 2h 14m to close')
    expect(sessionClock('preopen', now + 250_000, now)).toBe('Pre-open · opens in 4m 10s')
    expect(sessionClock('closed', now + 3 * 3_600_000, now)).toBe('Closed · opens in 3h 0m')
    expect(sessionClock('closed', at('2026-11-02T03:45:00Z'), at('2026-10-31T12:00:00Z'))).toBe('Closed · opens Mon 09:15')
    expect(sessionClock('holiday', at('2026-11-03T03:45:00Z'), now)).toBe('Holiday · opens Tue 09:15')
  })
})

describe('the research engine status (UI-SPEC 7.12a)', () => {
  test('says each state plainly, rounding the wake up to minutes', () => {
    expect(brainText({ state: 'ready', etaSeconds: null })).toBe('Research engine ready')
    expect(brainText({ state: 'waking', etaSeconds: 170 })).toBe('Waking, about 3 min')
    expect(brainText({ state: 'waking', etaSeconds: 181 })).toBe('Waking, about 4 min')
    expect(brainText({ state: 'waking', etaSeconds: 15 })).toBe('Waking, under a minute')
    expect(brainText({ state: 'waking', etaSeconds: null })).toBe('Waking')
    expect(brainText({ state: 'asleep', etaSeconds: null })).toBe('Asleep: it wakes when you ask')
    expect(brainText({ state: 'unavailable', etaSeconds: null })).toBe('Research engine unavailable')
  })
})
