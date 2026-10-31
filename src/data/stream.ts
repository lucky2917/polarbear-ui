// The one WebSocket to the engine (UI-SPEC 10.1, 9.1): topics are reference-counted, so a
// topic is subscribed while any screen wants it; after a reconnect every topic is subscribed
// again and a snapshot asked for before new ticks are applied.

import type { Msg } from './contract.ts'
import { ValueStore } from './store.ts'

export type Connection = 'connecting' | 'live' | 'reconnecting' | 'down'

/** UI-SPEC 9.1: 0.5, 1, 2, 4, 8 s, then every 8 s. */
export function backoffMs(attempt: number): number {
  return [500, 1_000, 2_000, 4_000, 8_000][Math.min(attempt, 4)]
}

/** After this many failed retries the engine is shown as unreachable; retries go on. */
export const DOWN_AFTER = 5
const PING_EVERY_MS = 5_000

export class Stream {
  readonly connection = new ValueStore<Connection>('connecting')
  /** Round trip of the last ping, in ms. */
  readonly rtt = new ValueStore<number | undefined>(undefined)
  private ws?: WebSocket
  private topics = new Map<string, number>()
  private handlers = new Set<(msg: Msg) => void>()
  private attempt = 0
  private retry?: ReturnType<typeof setTimeout>
  private ping?: ReturnType<typeof setInterval>
  private started = false

  constructor(private readonly url: () => string) {}

  onMessage(handler: (msg: Msg) => void): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  /** Follows the topics until the returned function is called. */
  subscribe(topics: string[]): () => void {
    const fresh = topics.filter((t) => {
      const n = this.topics.get(t) ?? 0
      this.topics.set(t, n + 1)
      return n === 0
    })
    if (fresh.length > 0) {
      this.send({ op: 'subscribe', topics: fresh })
      this.send({ op: 'snapshot', topics: fresh })
    }
    this.start()
    return () => {
      const gone = topics.filter((t) => {
        const n = (this.topics.get(t) ?? 1) - 1
        if (n > 0) this.topics.set(t, n)
        else this.topics.delete(t)
        return n === 0
      })
      if (gone.length > 0) this.send({ op: 'unsubscribe', topics: gone })
    }
  }

  /** Reconnects now; the Retry button. */
  retryNow(): void {
    clearTimeout(this.retry)
    this.attempt = 0
    this.open()
  }

  private start(): void {
    if (this.started) return
    this.started = true
    this.open()
  }

  private send(message: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message))
  }

  private open(): void {
    this.ws?.close()
    const ws = new WebSocket(this.url())
    this.ws = ws
    ws.onopen = () => {
      this.attempt = 0
      this.connection.set('live')
      const topics = [...this.topics.keys()]
      if (topics.length > 0) {
        this.send({ op: 'subscribe', topics })
        this.send({ op: 'snapshot', topics })
      }
      clearInterval(this.ping)
      const ping = () => this.send({ op: 'ping', t: Date.now() })
      ping()
      this.ping = setInterval(ping, PING_EVERY_MS)
    }
    ws.onmessage = (event) => {
      let msg: Msg
      try {
        msg = JSON.parse(String(event.data)) as Msg
      } catch {
        return
      }
      if (msg.type === 'pong') this.rtt.set(Date.now() - msg.t)
      this.handlers.forEach((h) => h(msg))
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      clearInterval(this.ping)
      this.rtt.set(undefined)
      this.connection.set(this.attempt >= DOWN_AFTER ? 'down' : 'reconnecting')
      this.retry = setTimeout(() => this.open(), backoffMs(this.attempt))
      this.attempt++
    }
  }
}

export const stream = new Stream(() => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v0/stream`)
