import { useMemo } from 'react'
import { candleHistory } from '../data/candles.ts'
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

/**
 * Today's 5-minute closes for a sparkline (D-65), from the history the chart shares, so drawing a row's sparkline
 * also readies its chart.
 */
export function fetchSpark(symbol: string): Promise<number[]> {
  return candleHistory(symbol, '5m')
    .then((h) => h.bars.filter((b) => istDate(b.t) === istDate(h.bars.at(-1)?.t ?? 0)).map((b) => b.c))
    .catch(() => [])
}
