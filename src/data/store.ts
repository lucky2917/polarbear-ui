// Live data held outside React (UI-SPEC 11): values are applied as they arrive and listeners
// are told once per animation frame, so a burst of ticks never renders a table twice.

type Listener = () => void

const schedule: (run: () => void) => void =
  typeof requestAnimationFrame === 'function' ? (run) => requestAnimationFrame(run) : (run) => setTimeout(run, 16)

/** Values by key; components follow one key, or every key, through `useSyncExternalStore`. */
export class KeyedStore<T> {
  private values = new Map<string, T>()
  private byKey = new Map<string, Set<Listener>>()
  private everyKey = new Set<Listener>()
  private changed = new Set<string>()
  private pending = false
  private version = 0
  private snapshot: { version: number; list: T[] } = { version: -1, list: [] }

  get(key: string): T | undefined {
    return this.values.get(key)
  }

  /** Every value, the same array until something changes. */
  list(): T[] {
    if (this.snapshot.version !== this.version) this.snapshot = { version: this.version, list: [...this.values.values()] }
    return this.snapshot.list
  }

  set(key: string, value: T): void {
    this.values.set(key, value)
    this.touch(key)
  }

  delete(key: string): void {
    if (this.values.delete(key)) this.touch(key)
  }

  clear(): void {
    for (const key of [...this.values.keys()]) this.delete(key)
  }

  subscribe(key: string, listener: Listener): () => void {
    let set = this.byKey.get(key)
    if (!set) this.byKey.set(key, (set = new Set()))
    set.add(listener)
    return () => {
      set.delete(listener)
      if (set.size === 0) this.byKey.delete(key)
    }
  }

  subscribeAll(listener: Listener): () => void {
    this.everyKey.add(listener)
    return () => this.everyKey.delete(listener)
  }

  private touch(key: string): void {
    this.version++
    this.changed.add(key)
    if (this.pending) return
    this.pending = true
    schedule(() => this.flush())
  }

  private flush(): void {
    this.pending = false
    const keys = [...this.changed]
    this.changed.clear()
    for (const key of keys) this.byKey.get(key)?.forEach((l) => l())
    if (keys.length > 0) this.everyKey.forEach((l) => l())
  }
}

/** One value; for the session, the connection and the like. */
export class ValueStore<T> {
  private listeners = new Set<Listener>()

  constructor(private value: T) {}

  get = (): T => this.value

  set(value: T): void {
    if (Object.is(value, this.value)) return
    this.value = value
    this.listeners.forEach((l) => l())
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}
