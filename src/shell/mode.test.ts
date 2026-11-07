import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function load(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  vi.stubGlobal('localStorage', storage)
  return import('./mode.ts')
}

test('Classic is the first mode, and a chosen mode is remembered for the next visit', async () => {
  const saved = new Map<string, string>()
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) }
  const first = await load(storage)
  expect(first.mode.get()).toBe('classic')
  first.chooseMode('cockpit')
  expect([first.mode.get(), saved.get('pb-mode')]).toEqual(['cockpit', 'cockpit'])
  vi.resetModules()
  expect((await load(storage)).mode.get()).toBe('cockpit')
})

test('a browser that refuses storage still switches, for this tab only', async () => {
  const refuse = () => {
    throw new Error('storage refused')
  }
  const { chooseMode, mode } = await load({ getItem: refuse, setItem: refuse })
  expect(mode.get()).toBe('classic')
  chooseMode('cockpit')
  expect(mode.get()).toBe('cockpit')
})

test('an unknown stored value is Classic', async () => {
  expect((await load({ getItem: () => 'terminal', setItem: () => undefined })).mode.get()).toBe('classic')
})
