import type { AskSource } from '../data/contract.ts'
import { formatSession } from '../format.ts'

/** Core's tool name in words: `symbol_history` reads "Symbol history". */
export function readableTool(tool: string): string {
  const words = tool.replaceAll('_', ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The sessions a source covers: a range, one session, or nothing when core sent no dates. */
export function sourceDays({ from, to }: AskSource): string | undefined {
  if (from && to && from !== to) return `${formatSession(from)} to ${formatSession(to)}`
  const day = from ?? to
  return day === undefined ? undefined : formatSession(day)
}
