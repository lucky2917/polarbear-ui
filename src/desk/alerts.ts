// What changed between two readings of a call, as the short lines the desk speaks: the entry filling, each target's
// first touch and the stop. Only what is new is said, so a refresh never repeats an alert.

import type { DeskCall } from '../data/contract.ts'

export type Seen = { filled: boolean; hits: string[]; stopped: boolean }

export const NOTHING_SEEN: Seen = { filled: false, hits: [], stopped: false }

export function seen(call: DeskCall | undefined): Seen {
  const o = call?.outcome
  if (!o || !o.filled) return NOTHING_SEEN
  return { filled: true, hits: o.hits.map((h) => h.label), stopped: o.stoppedAt !== null }
}

const price = (n: number) => n.toFixed(2)

/** The alerts for what `now` shows and `before` did not, in the order they happened. */
export function alerts(before: Seen, call: DeskCall): string[] {
  const o = call.outcome
  if (!o || !o.filled || !call.levels) return []
  const said: string[] = []
  if (!before.filled) said.push(`Entry triggered at ${price(o.fill)}`)
  for (const hit of o.hits) {
    if (before.hits.includes(hit.label)) continue
    const level = call.levels.find((l) => l.label === hit.label)
    said.push(`${hit.label.replace('%', ' percent')} target hit${level ? ` at ${price(level.price)}` : ''}`)
  }
  if (o.stoppedAt !== null && !before.stopped && call.plan) said.push(`Stop loss hit at ${price(call.plan.stop)}`)
  return said
}

/** Says each line aloud in the browser's own voice; silently does nothing where speech is not available. */
export function speak(lines: string[]) {
  if (lines.length === 0 || typeof speechSynthesis === 'undefined') return
  for (const line of lines) speechSynthesis.speak(new SpeechSynthesisUtterance(line))
}
