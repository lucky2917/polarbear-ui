// Provisional until polarbear-engine E1 publishes contract/v0.schema.json; then these
// are generated from or checked against it (UI-SPEC section 10).

export type ApiErrorBody = { code: string; message: string }

export type Me = { name: string }

// Our models' outputs (UI-SPEC 10.7; engine schema EdgeDay, AlertPage, TrackRecord and
// Analysis). `mock` is set only by the mock engine.

export type EdgeStatus = 'preview' | 'final' | 'final_unchecked' | 'none' | 'unreadable'

export type EdgePick = { symbol: string; chance: number; weight?: number; sector?: string }

export type GapDrop = { symbol: string; side: 'buy' | 'sell'; gapPct: number }

export type EdgeCall = {
  madeT: number
  model: string
  dataThrough: string
  filingsThroughT?: number
  stocks: number
  buy: EdgePick[]
  sell: EdgePick[]
  dropped: GapDrop[]
  gapCheckNote?: string
  fundsSkipped?: number
}

export type EdgeDay = { session: string; status: EdgeStatus; call?: EdgeCall; mock?: true }

export type Alert = {
  kind: 'filing' | 'risk'
  symbol: string
  t: number
  text: string
  category?: string
  mood?: number
  risk?: number
  mock?: true
}

export type SessionScore = { session: string; netBps: number; buysBeat: number; sellsLagged: number; said: number }

export type TrackRecord = {
  scoredT?: number
  edge: {
    sessions: number
    netBpsPerTrade?: number
    t?: number
    winningSessions?: number
    buysBeat?: number
    sellsLagged?: number
    said?: number
    bySession: SessionScore[]
  }
  bigMove?: { calls: number; said?: number; happened?: number }
  mock?: true
}

export type Horizon = { minutes: number; lowPct: number; medianPct: number; highPct: number }

export type Reason = { kind: string; text: string; sign?: '+' | '-'; t?: number }

export type Analysis = {
  symbol: string
  status: 'ok' | 'abstain_stale' | 'abstain_no_data'
  asofT?: number
  model?: string
  price?: number
  horizons?: Horizon[]
  shockRisk30?: number
  pBeatMarketToday?: number
  reasons?: Reason[]
  computedT: number
  cached: boolean
  mock?: true
}
