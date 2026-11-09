import { useEffect, useMemo, useState } from 'react'
import { fetchLines, type MindLine } from '../agent/mind/events.ts'
import { POLL_MS } from '../agent/mind/useMind.ts'
import { istToday } from '../predictions/describe.ts'
import { seniorState, type SeniorState } from './model.ts'

export type SeniorFeed = {
  /** Every line read so far, in the order core wrote them. */
  lines: MindLine[]
  state: SeniorState
  /** Why the last read failed; a later failed read keeps the lines and goes on polling. */
  error?: unknown
  /** The first read failed, so nothing is read again until `retry`. */
  failed: boolean
  /** Today's session, read again every 3 s while the page is visible. */
  live: boolean
  loaded: boolean
  retry: () => void
}

const NONE: MindLine[] = []

/** The Senior Trader's events for an IST session, from `GET /v0/agent/events?stream=senior`. */
export function useSenior(session: string): SeniorFeed {
  const [today] = useState(() => istToday(Date.now()))
  const live = session >= today
  const [attempt, setAttempt] = useState(0)
  const [feed, setFeed] = useState<{ key: string; lines: MindLine[]; error?: unknown; failed?: boolean }>()
  const key = `${attempt}|${session}`

  useEffect(() => {
    let cursor = '0'
    let lines = NONE
    let first = true
    let stopped = false
    let poll: ReturnType<typeof setTimeout> | undefined

    async function read() {
      if (first || document.visibilityState === 'visible') {
        try {
          const page = await fetchLines(session, cursor, 'senior')
          if (stopped) return
          cursor = page.next
          lines = page.lines.length > 0 ? [...lines, ...page.lines] : lines
          setFeed({ key, lines })
        } catch (error) {
          if (stopped) return
          setFeed({ key, lines, error, failed: first })
          if (first) return
        }
        first = false
      }
      if (live) poll = setTimeout(() => void read(), POLL_MS)
    }

    void read()
    return () => {
      stopped = true
      clearTimeout(poll)
    }
  }, [key, session, live])

  const fresh = feed?.key === key ? feed : undefined
  const lines = fresh?.lines ?? NONE
  const state = useMemo(() => seniorState(lines), [lines])
  return { lines, state, error: fresh?.error, failed: fresh?.failed ?? false, live, loaded: fresh !== undefined, retry: () => setAttempt((n) => n + 1) }
}
