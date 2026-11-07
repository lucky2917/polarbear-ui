import { describe, expect, test } from 'vitest'
import { ApiError } from '../data/api.ts'
import type { StrategySetup } from '../data/contract.ts'
import { BRAIN_TEXT, describeFailure, fromHundredths, plainVerdict, playbookFailure, playbookOrder, setupStatus, toHundredths } from './describe.ts'

const apiError = (status: number, code: string, message = 'from the engine') => new ApiError(status, { code, message })

describe('describeFailure', () => {
  test("shows core's reason for a rule it refused, beside the form", () => {
    const message = "'future' is not in the function library: sma, ema"
    expect(describeFailure(apiError(422, 'rule_invalid', message))).toEqual({ reason: message })
    expect(describeFailure(apiError(400, 'bad_request', 'name is too long'))).toEqual({ reason: 'name is too long' })
  })

  test('turns core being busy, slow or away into a plain line to retry', () => {
    expect(describeFailure(apiError(503, 'core_busy'))).toEqual({ retry: 'Another backtest is running. Try again in a few seconds.' })
    expect(describeFailure(apiError(504, 'core_timeout'))).toEqual({ retry: 'The backtest took too long. Try again.' })
    expect(describeFailure(apiError(503, 'core_unavailable'))).toEqual({ retry: 'The backtester is not available right now.' })
  })

  test('speaks of the research brain for a draft or a question', () => {
    expect(describeFailure(apiError(503, 'core_busy'), BRAIN_TEXT)).toEqual({ retry: 'The research brain is busy with another request. Try again in a minute.' })
    expect(describeFailure(apiError(504, 'core_timeout'), BRAIN_TEXT)).toEqual({ retry: 'The research brain took too long. Try again.' })
    expect(describeFailure(apiError(503, 'core_unavailable', 'the research brain is not reachable'), BRAIN_TEXT)).toEqual({
      retry: 'The research brain is not available right now.',
    })
    expect(describeFailure(apiError(422, 'rule_invalid', "it needs tomorrow's price"), BRAIN_TEXT)).toEqual({ reason: "it needs tomorrow's price" })
  })

  test('never shows an unknown error text', () => {
    expect(describeFailure(apiError(500, 'internal', 'panic at engine.rs:12'))).toEqual({ retry: 'The engine could not answer. Try again.' })
    expect(describeFailure(apiError(500, 'constructor'))).toEqual({ retry: 'The engine could not answer. Try again.' })
    expect(describeFailure(new TypeError('Failed to fetch'))).toEqual({ retry: 'Could not reach the engine.' })
  })
})

test('stop and target percents round-trip through hundredths without float drift', () => {
  expect(toHundredths(1.1)).toBe(110)
  expect(fromHundredths(toHundredths(1.1))).toBe(1.1)
  expect(fromHundredths(150)).toBe(1.5)
  expect(toHundredths(undefined)).toBeUndefined()
  expect(fromHundredths(undefined)).toBeUndefined()
})

const setup = (name: string, discovered: boolean, survives: boolean): StrategySetup => {
  const none = { trades: 0 }
  return { rule: { name, entry: 'gap() > 3' }, plain: name, verdict: name, overall: none, periods: { shaped: none, checked: none, unseen: none }, discovered, survives }
}

describe('the playbook', () => {
  test("puts survivors first and keeps core's order within each group", () => {
    const setups = [setup('a', true, false), setup('b', true, true), setup('c', false, false), setup('d', true, true)]
    expect(playbookOrder(setups).map((s) => s.rule.name)).toEqual(['b', 'd', 'a', 'c'])
  })

  test('labels a setup by how far it got', () => {
    expect(setupStatus(setup('a', true, true))).toEqual({ label: 'Survives', tone: 'aurora' })
    expect(setupStatus(setup('a', true, false))).toEqual({ label: 'Found, fails later', tone: 'warn' })
    expect(setupStatus(setup('a', false, false))).toEqual({ label: 'Not found', tone: 'muted' })
  })

  test('says why the playbook is missing', () => {
    expect(playbookFailure(apiError(404, 'not_found'))).toBe('Core has not built the playbook yet.')
    expect(playbookFailure(apiError(503, 'core_unavailable'))).toBe('The playbook could not be read.')
    expect(playbookFailure(apiError(500, 'internal', 'panic at bridge.rs:9'))).toBe('The engine could not answer. Try again.')
    expect(playbookFailure(new TypeError('Failed to fetch'))).toBe('Could not reach the engine.')
  })
})

describe('plainVerdict', () => {
  const verdict = (text: string, grossBps?: number) => plainVerdict({ verdict: text, overall: { trades: 4194, grossBps } })

  test("shortens core's verdict to a word or two, without judging anything itself", () => {
    expect(verdict('Holds up: profitable after every charge, on years it was not shaped on, and still when entered a session late.')).toEqual({ word: 'Works', tone: 'up' })
    expect(verdict('Not proven: it does not hold on the year it never saw.')).toEqual({ word: 'Not proven', tone: 'warn' })
    expect(verdict('Too few trades to judge: fewer than 30.')).toEqual({ word: 'Too few trades', tone: 'muted' })
  })

  test("a loss after charges says whether charges were what it could not survive", () => {
    expect(verdict('Does not work: it loses money after charges.', 5.13)).toEqual({ word: "Doesn't survive charges", tone: 'down' })
    expect(verdict('Does not work: it loses money after charges.', -19.7)).toEqual({ word: 'Loses money', tone: 'down' })
  })

  test('a verdict core adds later shows only as core wrote it', () => {
    expect(verdict('Paused: the data is being rebuilt.')).toBeUndefined()
  })
})
