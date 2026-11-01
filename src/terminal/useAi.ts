import { useMemo } from 'react'
import type { CandleHistory } from '../data/contract.ts'
import { request } from '../data/api.ts'
import { alerts as liveAlerts, edge as liveEdge, istDayStart, useIstDay, useValue } from '../data/live.ts'
import { fetchAlertPage, fetchEdge } from '../data/models.ts'
import { useRequest } from '../data/useRequest.ts'
import { edgeRanks, istDate, moveRisks, smartLists } from './ai.ts'

const REFRESH_MS = 60_000

/** UI-SPEC 7.2a: today's Morning Edge and alerts for the chips and smart lists, read once a minute and from the stream. */
export function useCockpitAi() {
  const day = useIstDay()
  const edgeAnswer = useRequest(`cockpit-edge|${day}`, () => fetchEdge(null), REFRESH_MS)
  const alertAnswer = useRequest(`cockpit-alerts|${day}`, () => fetchAlertPage(null), REFRESH_MS)
  const streamedEdge = useValue(liveEdge)
  const streamedAlerts = useValue(liveAlerts)
  const edge = streamedEdge ?? edgeAnswer.data ?? null
  const fetched = alertAnswer.data?.items
  return useMemo(() => {
    const alerts = streamedAlerts.length > 0 ? streamedAlerts : (fetched ?? [])
    const today = istDate(day)
    const risks = moveRisks(alerts, istDayStart(day))
    return { ranks: edgeRanks(edge, today), risks, lists: smartLists(edge, today, risks), alerts, delayedMinutes: alertAnswer.data?.delayedMinutes }
  }, [day, edge, streamedAlerts, fetched, alertAnswer.data?.delayedMinutes])
}

const sparks = new Map<string, Promise<number[]>>()

/** Today's 5-minute closes for a sparkline (D-63), asked once per symbol and shared by every row that shows it. */
export function fetchSpark(symbol: string): Promise<number[]> {
  let found = sparks.get(symbol)
  if (!found) {
    found = request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(symbol)}?interval=5m`)
      .then((h) => h.bars.filter((b) => istDate(b.t) === istDate(h.bars.at(-1)?.t ?? 0)).map((b) => b.c))
      .catch(() => {
        sparks.delete(symbol)
        return []
      })
    sparks.set(symbol, found)
  }
  return found
}
