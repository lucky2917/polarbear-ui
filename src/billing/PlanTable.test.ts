import { describe, expect, test } from 'vitest'
import { costRows } from './PlanTable.tsx'

const range = (min: number, max: number) => ({ min, max })
const FREE = { ask: range(8, 12), askThinking: range(15, 25), draft: range(8, 12), draftThinking: range(15, 25), backtest: 3, tradeCheck: 10, firstTradeCheckFree: true }
const PRO_FEATURES = ['deepThinking', 'unlimitedBacktests', 'unlimitedTradeChecks']

describe('what each action costs', () => {
  test('a free plan sees its prices and what Pro changes', () => {
    expect(costRows(FREE, PRO_FEATURES)).toEqual([
      ['Research Desk question', 'Usually 8 to 12 credits; 15 to 25 credits with deep thinking on Pro'],
      ['Strategy draft from an idea', 'Usually 8 to 12 credits; 15 to 25 credits with deep thinking on Pro'],
      ['Backtest', '3 credits, free on Pro'],
      ['Trade check', 'First one free, then 10 credits, free on Pro'],
    ])
  })

  test('on Pro an action that costs nothing reads free, once', () => {
    const rows = costRows({ ...FREE, backtest: 0, tradeCheck: 0 }, PRO_FEATURES)
    expect(rows[2]).toEqual(['Backtest', 'Free'])
    expect(rows[3]).toEqual(['Trade check', 'Free'])
  })
})
