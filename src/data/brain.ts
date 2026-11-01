// UI-SPEC 7.12a: the research engine sleeps when idle and takes minutes to wake, so screens that ask it wake it
// early and say honestly what state it is in (contract section 5).

import { useCallback, useEffect, useRef, useState } from 'react'
import { request } from './api.ts'

export type BrainState = 'ready' | 'waking' | 'asleep' | 'unavailable'
export type BrainStatus = { state: BrainState; etaSeconds: number | null }

const POLL_MS = 15_000
const WAKE_GAP_MS = 60_000

export const fetchBrainStatus = () => request<BrainStatus>('GET', '/v0/brain/status')
export const wakeBrain = () => request<BrainStatus>('POST', '/v0/brain/wake')

/** The line under the question box. */
export function brainText({ state, etaSeconds }: BrainStatus): string {
  switch (state) {
    case 'ready':
      return 'Research engine ready'
    case 'waking':
      if (etaSeconds === null) return 'Waking'
      return etaSeconds < 60 ? 'Waking, under a minute' : `Waking, about ${Math.ceil(etaSeconds / 60)} min`
    case 'asleep':
      return 'Asleep: it wakes when you ask'
    case 'unavailable':
      return 'Research engine unavailable'
  }
}

/**
 * Wakes the engine when the screen opens and on `nudge` (the person typing), at most once a minute, and asks
 * again every 15 s while it wakes. A status that cannot be read shows nothing rather than a guess.
 */
export function useBrain(): { status?: BrainStatus; nudge: () => void; refresh: () => void } {
  const [status, setStatus] = useState<BrainStatus>()
  const lastWake = useRef(0)
  const nudge = useCallback(() => {
    if (Date.now() - lastWake.current < WAKE_GAP_MS) return
    lastWake.current = Date.now()
    wakeBrain().then(setStatus, () => setStatus(undefined))
  }, [])
  const refresh = useCallback(() => void fetchBrainStatus().then(setStatus, () => setStatus(undefined)), [])

  useEffect(nudge, [nudge])
  useEffect(() => {
    if (status?.state !== 'waking') return
    const timer = setTimeout(refresh, POLL_MS)
    return () => clearTimeout(timer)
  }, [status, refresh])

  return { status, nudge, refresh }
}
