import { describe, expect, test } from 'vitest'
import { firstScreen, STEPS } from './steps.ts'

describe('onboarding routing (UI-SPEC D-44)', () => {
  test('each answer to the last question opens its screen', () => {
    expect(firstScreen('trade_check')).toEqual({ path: '/trades', name: 'Trade check' })
    expect(firstScreen('strategy')).toEqual({ path: '/strategies', name: 'Strategy Builder' })
    expect(firstScreen('research')).toEqual({ path: '/research', name: 'Research Desk' })
    expect(firstScreen('predictions')).toEqual({ path: '/predictions', name: 'Predictions' })
  })

  test('a skipped last question opens Trade check, the free first win', () => {
    expect(firstScreen(null)).toEqual({ path: '/trades', name: 'Trade check' })
  })

  test('there are at most three steps, asking the profile fields in order', () => {
    expect(STEPS.map((s) => s.field)).toEqual(['trades', 'experience', 'firstWant'])
  })
})
