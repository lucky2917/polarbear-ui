import type { Outcome } from '../components/StationLog.tsx'
import type { Run } from '../components/useStreamed.ts'
import type { AskAnswer, AskSource } from '../data/contract.ts'
import { formatSession } from '../format.ts'

/** Core's tool name in words: `symbol_history` reads "Symbol history". */
export function readableTool(tool: string): string {
  const words = tool.replaceAll('_', ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Core's link checker reads a link the same way: no spaces, quotes, brackets or angle brackets, and sentence
// punctuation after it is not part of it.
const WEB_LINK = /https?:\/\/[^\s<>"'()[\]]*[^\s<>"'()[\].,;:!]/g

/** An answer's text in pieces, each web link with the address it opens. */
export function linkParts(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = []
  let at = 0
  for (const match of text.matchAll(WEB_LINK)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) })
    parts.push({ text: match[0], href: match[0] })
    at = match.index + match[0].length
  }
  if (at < text.length) parts.push({ text: text.slice(at) })
  return parts
}

/** The sessions a source covers: a range, one session, or nothing when core sent no dates. */
export function sourceDays({ from, to }: AskSource): string | undefined {
  if (from && to && from !== to) return `${formatSession(from)} to ${formatSession(to)}`
  const day = from ?? to
  return day === undefined ? undefined : formatSession(day)
}

/** What Polar does when an answer arrives (UI-SPEC 8a): nods on a checked answer, tilts on a decline. */
export function answerOutcome(reply: Pick<AskAnswer, 'answer'>, log: { checks: { passed: number; total: number }[] } | undefined): 'found' | 'unsure' {
  const fullPass = (log?.checks ?? []).every((c) => c.passed === c.total)
  return reply.answer !== undefined && fullPass ? 'found' : 'unsure'
}

/** How a question's run ended, for the board's head and Polar; undefined while it works. */
export function runOutcome(run: Run<AskAnswer>): Outcome | undefined {
  if (run.state === 'done') return answerOutcome(run.result, run.log)
  if (run.state === 'paused') return 'paused'
  return run.state === 'failed' ? 'error' : undefined
}
