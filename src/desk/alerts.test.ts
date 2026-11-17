import { describe, expect, it } from 'vitest'
import type { DeskCall } from '../data/contract.ts'
import { alerts, NOTHING_SEEN, seen } from './alerts.ts'

const levels = [
  { label: '10%', fraction: 0.1, price: 66.6 },
  { label: '16.66%', fraction: 1 / 6, price: 70.65 },
]

function call(outcome: DeskCall['outcome']): DeskCall {
  return { levels, outcome, plan: { entry: 60.55, stop: 49, liveFrom: 0, atClose: false, why: '' } } as DeskCall
}

describe('desk alerts', () => {
  it('says the fill, each new target and the stop once, in order', () => {
    const first = call({ filled: true, filledAt: 1, fill: 60.55, hits: [{ label: '10%', at: 2 }], stoppedAt: null, highAfter: 67, lowAfter: 60, bestRun: 0.1, worstDip: 0, exits: [], bestExit: null })
    expect(alerts(NOTHING_SEEN, first)).toEqual(['Entry triggered at 60.55', '10 percent target hit at 66.60'])
    const later = call({ filled: true, filledAt: 1, fill: 60.55, hits: [{ label: '10%', at: 2 }, { label: '16.66%', at: 3 }], stoppedAt: 4, highAfter: 71, lowAfter: 48, bestRun: 0.17, worstDip: -0.2, exits: [], bestExit: null })
    expect(alerts(seen(first), later)).toEqual(['16.66 percent target hit at 70.65', 'Stop loss hit at 49.00'])
    expect(alerts(seen(later), later)).toEqual([])
  })

  it('says nothing before the entry fills', () => {
    expect(alerts(NOTHING_SEEN, call({ filled: false }))).toEqual([])
    expect(seen(undefined)).toEqual(NOTHING_SEEN)
  })
})
