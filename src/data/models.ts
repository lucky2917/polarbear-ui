// The only code that reads the field names of our models' outputs (UI-SPEC 10.7).
// Anything that does not match becomes null, which the screen shows as unreadable.

import { ApiError, request } from './api.ts'
import type { Alert, Analysis, EdgeDay, EdgeHistoryIndex, EdgeHistoryYear, EdgeLive, TrackRecord } from './contract.ts'

type Fields = Record<string, unknown>

const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const isChance = (v: unknown): v is number => isNumber(v) && v >= 0 && v <= 1
const optional = (v: unknown, is: (x: unknown) => boolean) => v === undefined || is(v)
const listOf = (v: unknown, is: (x: unknown) => boolean) => Array.isArray(v) && v.every(is)
const oneOf = <T extends string>(values: readonly T[]) => (v: unknown): v is T => values.includes(v as T)

const isPick = (v: unknown) =>
  isFields(v) && isText(v.symbol) && isChance(v.chance) && optional(v.weight, isChance) && optional(v.sector, isText)

const isDrop = (v: unknown) => isFields(v) && isText(v.symbol) && oneOf(['buy', 'sell'])(v.side) && isNumber(v.gapPct)

const isCount = (v: unknown) => isNumber(v) && Number.isInteger(v) && v >= 0

const isCall = (v: unknown) =>
  isFields(v) &&
  isNumber(v.madeT) &&
  isText(v.model) &&
  isText(v.dataThrough) &&
  optional(v.filingsThroughT, isNumber) &&
  isNumber(v.stocks) &&
  listOf(v.buy, isPick) &&
  listOf(v.sell, isPick) &&
  listOf(v.dropped, isDrop) &&
  optional(v.gapCheckNote, isText) &&
  optional(v.fundsSkipped, isNumber) &&
  optional(v.lockedBuy, isCount) &&
  optional(v.lockedSell, isCount)

const WITH_LISTS = ['preview', 'final', 'final_unchecked'] as const
const WITHOUT_LISTS = ['none', 'unreadable'] as const

export function parseEdgeDay(v: unknown): EdgeDay | null {
  if (!isFields(v) || !isText(v.session)) return null
  if (oneOf(WITH_LISTS)(v.status) && isCall(v.call)) return v as EdgeDay
  if (oneOf(WITHOUT_LISTS)(v.status) && v.call === undefined) return v as EdgeDay
  return null
}

const isAlert = (v: unknown) =>
  isFields(v) &&
  oneOf(['filing', 'risk'])(v.kind) &&
  isText(v.symbol) &&
  isNumber(v.t) &&
  isText(v.text) &&
  optional(v.category, isText) &&
  optional(v.mood, isNumber) &&
  optional(v.risk, isChance)

export function parseAlerts(v: unknown): Alert[] | null {
  return isFields(v) && listOf(v.items, isAlert) ? (v.items as Alert[]) : null
}

const isScore = (v: unknown) =>
  isFields(v) &&
  isText(v.session) &&
  isNumber(v.netBps) &&
  isChance(v.buysBeat) &&
  isChance(v.sellsLagged) &&
  isChance(v.said)

export function parseTrackRecord(v: unknown): TrackRecord | null {
  if (!isFields(v) || !isFields(v.edge) || !optional(v.scoredT, isNumber)) return null
  const e = v.edge
  const summary = [e.netBpsPerTrade, e.t].every((x) => optional(x, isNumber)) &&
    [e.winningSessions, e.buysBeat, e.sellsLagged, e.said].every((x) => optional(x, isChance))
  const bigMove = v.bigMove === undefined ||
    (isFields(v.bigMove) && isNumber(v.bigMove.calls) && optional(v.bigMove.said, isChance) && optional(v.bigMove.happened, isChance))
  return isNumber(e.sessions) && summary && listOf(e.bySession, isScore) && bigMove ? (v as TrackRecord) : null
}

const isHorizon = (v: unknown) =>
  isFields(v) &&
  isNumber(v.minutes) &&
  isNumber(v.lowPct) &&
  isNumber(v.medianPct) &&
  isNumber(v.highPct) &&
  v.lowPct <= v.medianPct &&
  v.medianPct <= v.highPct

const isReason = (v: unknown) =>
  isFields(v) && isText(v.kind) && isText(v.text) && optional(v.sign, oneOf(['+', '-'])) && optional(v.t, isNumber)

export function parseAnalysis(v: unknown): Analysis | null {
  if (!isFields(v) || !isText(v.symbol) || !isNumber(v.computedT) || typeof v.cached !== 'boolean') return null
  const fields =
    optional(v.asofT, isNumber) &&
    optional(v.model, isText) &&
    optional(v.price, isNumber) &&
    optional(v.horizons, (h) => listOf(h, isHorizon)) &&
    optional(v.shockRisk30, isChance) &&
    optional(v.pBeatMarketToday, isChance) &&
    optional(v.reasons, (r) => listOf(r, isReason))
  if (!fields) return null
  if (v.status === 'ok') return Array.isArray(v.horizons) && v.horizons.length > 0 ? (v as Analysis) : null
  return oneOf(['abstain_stale', 'abstain_no_data'])(v.status) ? (v as Analysis) : null
}

const isMove = (v: unknown) => v === null || (isNumber(v) && Math.abs(v) <= 0.2)

const isLivePick = (v: unknown) =>
  isFields(v) && isText(v.symbol) && oneOf(['buy', 'sell'])(v.side) && isMove(v.move) && (v.ltp === null || isNumber(v.ltp))

const LIVE_COUNTS = ['picks', 'priced', 'universe', 'universePriced'] as const
const LIVE_MOVES = ['leadersMove', 'laggardsMove', 'average'] as const
const LIVE_SHARES = ['leadersBeating', 'laggardsLagging', 'said'] as const

export function parseEdgeLive(v: unknown): EdgeLive | null {
  if (!isFields(v) || !isText(v.session) || !isNumber(v.asOfT) || !optional(v.byPick, (b) => listOf(b, isLivePick))) return null
  const live = { ...v, byPick: v.byPick ?? [] } as EdgeLive
  if (isText(v.waiting)) return LIVE_COUNTS.every((k) => optional(v[k], isNumber)) ? live : null
  const scored =
    isNumber(v.netBps) &&
    LIVE_COUNTS.every((k) => isNumber(v[k])) &&
    LIVE_MOVES.every((k) => isNumber(v[k])) &&
    LIVE_SHARES.every((k) => isChance(v[k]))
  return scored ? live : null
}

const sessionQuery = (session: string | null) => (session ? `?session=${encodeURIComponent(session)}` : '')

export async function fetchEdge(session: string | null): Promise<EdgeDay | null> {
  return parseEdgeDay(await request<unknown>('GET', `/v0/edge${sessionQuery(session)}`))
}

export async function fetchAlerts(session: string | null): Promise<Alert[] | null> {
  return (await fetchAlertPage(session))?.items ?? null
}

/** Today's alerts and, on a free plan, how late they arrive (contract section 9). */
export async function fetchAlertPage(session: string | null): Promise<{ items: Alert[]; delayedMinutes?: number } | null> {
  const page = await request<unknown>('GET', `/v0/alerts${sessionQuery(session)}`)
  const items = parseAlerts(page)
  if (!items) return null
  const delay = (page as { delayedMinutes?: unknown }).delayedMinutes
  return { items, delayedMinutes: typeof delay === 'number' ? delay : undefined }
}

/** `missing`: the engine has no live score for the session, or no live score route yet. `locked`: the plan lacks it. */
export type EdgeLiveResult =
  | { state: 'ready'; live: EdgeLive }
  | { state: 'locked' }
  | { state: 'missing' }
  | { state: 'unreadable' }
  | { state: 'failed' }

/** Never rejects, so a refresh keeps running through a failed answer; the failure is shown instead of old figures. */
export async function fetchEdgeLive(session: string): Promise<EdgeLiveResult> {
  try {
    const live = parseEdgeLive(await request<unknown>('GET', `/v0/edge/live${sessionQuery(session)}`))
    return live ? { state: 'ready', live } : { state: 'unreadable' }
  } catch (error) {
    if (error instanceof ApiError && error.code === 'plan_required') return { state: 'locked' }
    return error instanceof ApiError && error.status === 404 ? { state: 'missing' } : { state: 'failed' }
  }
}

const NO_RECORD: TrackRecord = { edge: { sessions: 0, bySession: [] } }

export async function fetchTrackRecord(): Promise<TrackRecord | null> {
  try {
    return parseTrackRecord(await request<unknown>('GET', '/v0/track-record'))
  } catch (error) {
    // 404: core has scored nothing yet.
    if (error instanceof ApiError && error.status === 404) return NO_RECORD
    throw error
  }
}

// A session the date formatters can read; a malformed one would throw there instead of showing as unreadable.
const isSessionDate = (v: unknown) => isText(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const isIstStamp = (v: unknown) => isText(v) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(v) && isSessionDate(v.slice(0, 10))
const isYear = (v: unknown) => isNumber(v) && Number.isInteger(v)

const isExtreme = (v: unknown) => isFields(v) && isSessionDate(v.session) && isNumber(v.netBps)

const isHistorySummary = (v: unknown) =>
  isFields(v) &&
  isCount(v.sessions) &&
  [v.netBps, v.totalBps, v.t].every((x) => optional(x, isNumber)) &&
  optional(v.winningDays, isChance) &&
  optional(v.best, isExtreme) &&
  optional(v.worst, isExtreme)

export function parseEdgeHistory(v: unknown): EdgeHistoryIndex | null {
  const ok =
    isFields(v) &&
    isIstStamp(v.updatedAt) &&
    isNumber(v.costBps) &&
    isSessionDate(v.liveFrom) &&
    listOf(v.method, isText) &&
    listOf(v.years, (y) => isFields(y) && isYear(y.year) && isHistorySummary(y.backtest) && isHistorySummary(y.live)) &&
    isHistorySummary(v.backtest) &&
    isHistorySummary(v.live)
  return ok ? (v as EdgeHistoryIndex) : null
}

const isHistoryPick = (v: unknown) =>
  isFields(v) && isText(v.symbol) && optional(v.sector, isText) && optional(v.weight, isChance) && isNumber(v.movePct) && isNumber(v.vsAveragePct)

const isMarket = (v: unknown) =>
  isFields(v) &&
  optional(v.niftyPct, isNumber) &&
  isNumber(v.averagePct) &&
  isCount(v.stocks) &&
  isFields(v.sectors) &&
  Object.values(v.sectors).every(isNumber)

const isHistoryDay = (v: unknown) =>
  isFields(v) &&
  isSessionDate(v.session) &&
  oneOf(['backtest', 'live'])(v.kind) &&
  optional(v.model, isText) &&
  optional(v.madeAt, isIstStamp) &&
  [v.grossBps, v.netBps, v.buySideBps, v.sellSideBps].every(isNumber) &&
  listOf(v.buy, isHistoryPick) &&
  listOf(v.sell, isHistoryPick) &&
  listOf(v.dropped, isDrop) &&
  isMarket(v.market) &&
  listOf(v.report, isText) &&
  optional(v.lockedBuy, isCount) &&
  optional(v.lockedSell, isCount)

export function parseEdgeHistoryYear(v: unknown): EdgeHistoryYear | null {
  const ok =
    isFields(v) &&
    isYear(v.year) &&
    isNumber(v.costBps) &&
    isHistorySummary(v.backtest) &&
    isHistorySummary(v.live) &&
    listOf(v.days, isHistoryDay)
  return ok ? (v as EdgeHistoryYear) : null
}

/** `missing`: core has written no history, or none for that year (or the year is not one). */
export type HistoryResult<T> = { state: 'ready'; history: T } | { state: 'missing' } | { state: 'unreadable' }

async function fetchHistory<T>(path: string, parse: (v: unknown) => T | null): Promise<HistoryResult<T>> {
  try {
    const history = parse(await request<unknown>('GET', path))
    return history ? { state: 'ready', history } : { state: 'unreadable' }
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return { state: 'missing' }
    if (error instanceof ApiError && error.code === 'core_unavailable') return { state: 'unreadable' }
    throw error
  }
}

export const fetchEdgeHistory = () => fetchHistory('/v0/public/edge-history', parseEdgeHistory)

export const fetchEdgeHistoryYear = (year: string) => fetchHistory(`/v0/edge/history/${encodeURIComponent(year)}`, parseEdgeHistoryYear)

export const CORE_STATES = ['unknown_symbol', 'core_busy', 'core_timeout', 'core_unavailable'] as const

export type AnalysisResult =
  | { state: 'ready'; analysis: Analysis }
  | { state: 'unreadable' }
  | { state: (typeof CORE_STATES)[number] }

export async function fetchAnalysis(symbol: string): Promise<AnalysisResult> {
  try {
    const analysis = parseAnalysis(await request<unknown>('GET', `/v0/analyse/${encodeURIComponent(symbol)}`))
    return analysis ? { state: 'ready', analysis } : { state: 'unreadable' }
  } catch (error) {
    if (error instanceof ApiError && oneOf(CORE_STATES)(error.code)) return { state: error.code }
    throw error
  }
}
