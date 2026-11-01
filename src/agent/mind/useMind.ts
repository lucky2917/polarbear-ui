import { useEffect, useState } from 'react'
import { reducedMotion } from '../../components/motion.ts'
import { fetchLines, mergeLines, type MindLine, type MindNodes } from './events.ts'

// Platform contract section 11: polled every 3 s while the page is open, until a stream topic exists.
export const POLL_MS = 3_000
// Lines that arrive together are played out one after another within the poll, so the tree grows as the agents worked.
const PLAY_MS = 2_400
const PLAY_STEP_MAX = 180
// A backlog this long, as after the page was hidden for a while, lands at once.
const PLAY_MAX = 80

export type MindFeed = {
  nodes: MindNodes
  /** The steps the first read found, which arrive together as one reveal rather than one by one. */
  initial: ReadonlySet<string>
  loaded: boolean
  failed: boolean
  /** When the last poll succeeded, while later polls are failing. */
  behindSince?: number
  retry: () => void
}

const EMPTY: MindNodes = new Map()
const NONE: ReadonlySet<string> = new Set()

/**
 * The session's steps, read from the start and then every 3 s while the page is visible and `live`. A failed poll keeps
 * what is shown (each line is a fact that stays true) and says since when it is behind; a failed first read shows the
 * failure until `retry`.
 */
export function useMind(session: string, live: boolean): MindFeed {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; nodes: MindNodes; initial: ReadonlySet<string>; failed: boolean; behindSince?: number }>()
  const key = `${attempt}|${session}`

  useEffect(() => {
    let cursor = '0'
    let nodes = EMPTY
    let first = true
    let lastOk = 0
    let initial: ReadonlySet<string> = new Set()
    let poll: ReturnType<typeof setTimeout> | undefined
    const playing = new Set<ReturnType<typeof setTimeout>>()
    let stopped = false

    const show = (lines: MindLine[]) => {
      nodes = mergeLines(nodes, lines)
      setState({ key, nodes, initial, failed: false })
    }

    function play(lines: MindLine[]) {
      if (reducedMotion() || lines.length === 1 || lines.length > PLAY_MAX) return show(lines)
      const step = Math.min(PLAY_STEP_MAX, PLAY_MS / lines.length)
      lines.forEach((line, i) => {
        const timer = setTimeout(() => {
          playing.delete(timer)
          show([line])
        }, i * step)
        playing.add(timer)
      })
    }

    async function read() {
      if (document.visibilityState === 'visible' || first) {
        try {
          const page = await fetchLines(session, cursor)
          if (stopped) return
          cursor = page.next
          lastOk = Date.now()
          if (first) {
            initial = new Set(page.lines.map((line) => line.id))
            show(page.lines)
          } else if (page.lines.length > 0) {
            play(page.lines)
          } else {
            setState((s) => (s?.behindSince === undefined ? s : { key, nodes, initial, failed: false }))
          }
        } catch {
          if (stopped) return
          setState({ key, nodes, initial, failed: first, behindSince: first ? undefined : lastOk })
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
      for (const timer of playing) clearTimeout(timer)
    }
  }, [key, session, live])

  const fresh = state?.key === key ? state : undefined
  return {
    nodes: fresh?.nodes ?? EMPTY,
    initial: fresh?.initial ?? NONE,
    loaded: fresh !== undefined,
    failed: fresh?.failed ?? false,
    behindSince: fresh?.behindSince,
    retry: () => setAttempt((n) => n + 1),
  }
}
