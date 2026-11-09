import { afterEach, describe, expect, test, vi } from 'vitest'
import { fetchLines, mergeLines, PAGE_MAX, parseLine, type MindLine, type MindNodes } from './events.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

const open: MindLine = { t: 1, id: 'a-2', parent: 'a-1', agent: null, stage: 'edge', state: 'running', label: 'Reading the Morning Edge picks' }
const close: MindLine = { t: 7, id: 'a-2', state: 'done', detail: '25 likely leaders and 25 likely laggards from 500 ranked stocks', data: { ranked: 500 } }

describe('parseLine', () => {
  test('keeps lines of the contract shape', () => {
    expect(parseLine(open)).toEqual(open)
    expect(parseLine(close)).toEqual(close)
  })

  test('drops lines that are not', () => {
    for (const bad of [null, [], 'x', { t: 1 }, { id: 'a' }, { t: 'now', id: 'a' }, { t: 1, id: '' }, { ...open, state: 'thinking' },
      { ...open, data: [1] }, { ...open, parent: 3 }, { ...open, label: 5 }, { t: Infinity, id: 'a' }]) {
      expect(parseLine(bad)).toBeNull()
    }
  })
})

describe('mergeLines', () => {
  test('a later line with the same id updates the step and keeps where it opened', () => {
    const nodes = mergeLines(new Map(), [{ ...open, data: { model: 'edge-2026-10-21' } }, close])
    expect(nodes.get('a-2')).toEqual({
      id: 'a-2',
      t0: 1,
      t: 7,
      parent: 'a-1',
      agent: null,
      stage: 'edge',
      state: 'done',
      label: 'Reading the Morning Edge picks',
      detail: close.detail,
      data: { model: 'edge-2026-10-21', ranked: 500 },
    })
  })

  test('returns a new map and leaves the old one as it was', () => {
    const before: MindNodes = mergeLines(new Map(), [open])
    const after = mergeLines(before, [close])
    expect(after).not.toBe(before)
    expect(before.get('a-2')?.state).toBe('running')
  })

  test('a line seen again, or older than the step, never takes it back', () => {
    const nodes = mergeLines(new Map(), [open, close, open, { t: 3, id: 'a-2', state: 'failed' }])
    expect(nodes.get('a-2')?.state).toBe('done')
    expect(mergeLines(nodes, [close])).toEqual(nodes)
  })

  test('an opening line is running until it says otherwise, and keeps first-seen order', () => {
    const nodes = mergeLines(new Map(), [{ t: 1, id: 'p', stage: 'plan', label: 'Morning plan' }, open])
    expect(nodes.get('p')?.state).toBe('running')
    expect([...nodes.keys()]).toEqual(['p', 'a-2'])
  })
})

describe('fetchLines', () => {
  const line = (n: number) => ({ t: n, id: `x-${n}`, state: 'done' })

  test('asks again at once while pages are full, then returns every line and the last cursor', async () => {
    const pages = [
      { items: Array.from({ length: PAGE_MAX }, (_, i) => line(i)), next: '400000' },
      { items: [line(PAGE_MAX), { junk: true }], next: '400210' },
    ]
    const fetch = vi.fn(async () => Response.json(pages.shift()))
    vi.stubGlobal('fetch', fetch)
    const page = await fetchLines('2026-10-30', '0')
    expect(page.lines).toHaveLength(PAGE_MAX + 1)
    expect(page.next).toBe('400210')
    expect(fetch.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      '/v0/agent/events?session=2026-10-30&after=0',
      '/v0/agent/events?session=2026-10-30&after=400000',
    ])
  })

  test("reads the Senior Trader's own stream when asked for it", async () => {
    const fetch = vi.fn(async () => Response.json({ items: [line(1)], next: '40' }))
    vi.stubGlobal('fetch', fetch)
    await fetchLines('2026-11-11', '0', 'senior')
    expect(fetch.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['/v0/agent/events?session=2026-11-11&after=0&stream=senior'])
  })

  test('a session with no file yet answers no lines and takes the cursor back to the start', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [], next: '0' })))
    await expect(fetchLines('2026-11-02', '5120')).resolves.toEqual({ lines: [], next: '0' })
  })

  test('stops when a full page does not move the cursor', async () => {
    const fetch = vi.fn(async () => Response.json({ items: Array.from({ length: PAGE_MAX }, (_, i) => line(i)), next: '9' }))
    vi.stubGlobal('fetch', fetch)
    await fetchLines('2026-10-30', '9')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  test('an answer without the contract shape is a failure, not an empty tree', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: 'nope' })))
    await expect(fetchLines('2026-10-30', '0')).rejects.toThrow()
  })
})
