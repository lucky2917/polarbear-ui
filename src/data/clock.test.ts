import { describe, expect, test } from 'vitest'
import { brainText } from './brain.ts'
import { countdown, longCountdown, sessionClock, sessionTone } from './clock.ts'

const at = (iso: string) => Date.parse(iso)

describe('the session clock (UI-SPEC 7.2a)', () => {
  test('counts down to the next change, with seconds only in the last hour', () => {
    expect(countdown((2 * 60 + 14) * 60_000 + 30_000)).toBe('2h 14m')
    expect(countdown(4 * 60_000 + 10_000)).toBe('4m 10s')
    expect(countdown(-5_000)).toBe('0m 0s')
  })

  test('reads each phase from the engine, not the browser clock', () => {
    const now = at('2026-11-02T07:46:00Z')
    expect(sessionClock('open', at('2026-11-02T10:00:00Z'), now)).toBe('Open · 2h 14m left')
    expect(sessionClock('preopen', now + 250_000, now)).toBe('Pre-open · opens in 4m 10s')
    expect(sessionClock('closed', now + 3 * 3_600_000, now)).toBe('Closed · opens in 3h 0m')
    expect(sessionClock('closed', at('2026-11-02T03:45:00Z'), at('2026-10-31T12:00:00Z'))).toBe('Closed · opens Mon 09:15')
    expect(sessionClock('holiday', at('2026-11-03T03:45:00Z'), now)).toBe('Holiday · opens Tue 09:15')
  })
})

describe('the accent follows the trading day (D-98)', () => {
  // Wednesday 4 Nov 2026 in IST, a trading day; Saturday 7 Nov a weekend.
  const wedOpen = at('2026-11-04T03:30:00Z')
  test('reads the phase, and a closed phase by when it next changes', () => {
    expect(sessionTone('open', at('2026-11-04T10:00:00Z'), at('2026-11-04T05:00:00Z'))).toBe('session')
    expect(sessionTone('preopen', at('2026-11-04T03:45:00Z'), at('2026-11-04T03:35:00Z'))).toBe('dawn')
    expect(sessionTone('closed', wedOpen, at('2026-11-04T01:00:00Z')), 'before the pre-open of a trading day').toBe('dawn')
    expect(sessionTone('closed', at('2026-11-05T03:30:00Z'), at('2026-11-04T10:05:00Z')), 'after the close').toBe('dusk')
    expect(sessionTone('closed', at('2026-11-09T03:30:00Z'), at('2026-11-06T17:00:00Z')), 'Friday evening').toBe('dusk')
    expect(sessionTone('closed', at('2026-11-09T03:30:00Z'), at('2026-11-07T06:00:00Z')), 'Saturday').toBe('closed')
    expect(sessionTone('closed', at('2026-11-09T03:30:00Z'), at('2026-11-07T18:31:00Z')), 'just after Saturday turns Sunday in IST').toBe('closed')
    expect(sessionTone('holiday', at('2026-11-10T03:30:00Z'), at('2026-11-09T11:00:00Z'))).toBe('closed')
  })

  test('counts days for a change more than a day away', () => {
    expect(longCountdown((2 * 24 + 8) * 3_600_000 + 60_000)).toBe('2d 8h')
    expect(longCountdown(3 * 3_600_000)).toBe('3h 0m')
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
