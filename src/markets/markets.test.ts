import { describe, expect, test } from 'vitest'
import type { Bar } from '../data/contract.ts'
import { heat, lastSession, linePoints } from './markets.ts'

// UI-SPEC 5.1 tokens.
const DARK = { down: '#FF5468', mid: '#18212F', up: '#22C98A', text: '#E6EDF7', bg: '#06090F' }
const LIGHT = { down: '#D7263D', mid: '#EEF2F8', up: '#0B9D66', text: '#0A1220', bg: '#F4F7FB' }

describe('heat', () => {
  test('no change is the middle colour', () => {
    expect(heat(0, DARK).fill).toBe('rgb(24, 33, 47)')
  })

  test('saturates at plus and minus 4% (UI-SPEC 7.3)', () => {
    expect(heat(4, DARK).fill).toBe('rgb(34, 201, 138)')
    expect(heat(9.5, DARK).fill).toBe(heat(4, DARK).fill)
    expect(heat(-4, DARK).fill).toBe('rgb(255, 84, 104)')
    expect(heat(-40, DARK).fill).toBe(heat(-4, DARK).fill)
  })

  test('blends linearly in between', () => {
    expect(heat(2, DARK).fill).toBe('rgb(29, 117, 93)')
  })

  test('a change that is not a number reads as no change', () => {
    expect(heat(Number.NaN, DARK).fill).toBe(heat(0, DARK).fill)
  })

  test('labels in whichever text token reads better on the tile', () => {
    expect(heat(0, DARK).ink).toBe(DARK.text)
    expect(heat(4, DARK).ink).toBe(DARK.bg)
    expect(heat(-4, DARK).ink).toBe(DARK.bg)
    expect(heat(0, LIGHT).ink).toBe(LIGHT.text)
    expect(heat(4, LIGHT).ink).toBe(LIGHT.text)
    expect(heat(-4, LIGHT).ink).toBe(LIGHT.bg)
  })
})

test('lastSession keeps the bars of the last IST day', () => {
  const istMidnight = 1_793_298_600_000
  const bar = (t: number): Bar => ({ t, o: 1, h: 1, l: 1, c: 1, v: 0 })
  const bars = [bar(istMidnight - 60_000), bar(istMidnight + 13_500_000), bar(istMidnight + 13_800_000)]
  expect(lastSession(bars)).toEqual(bars.slice(1))
  expect(lastSession([])).toEqual([])
})

test('linePoints fills the box with the lowest value at the bottom', () => {
  expect(linePoints([1, 3, 2], 100, 40)).toBe('0,40 50,0 100,20')
  expect(linePoints([5, 5], 100, 40)).toBe('0,20 100,20')
  expect(linePoints([7], 100, 40)).toBe('0,20 100,20')
  expect(linePoints([], 100, 40)).toBe('')
})
