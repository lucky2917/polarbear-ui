// The shapes polarbear-engine publishes in contract/v0.schema.json (UI-SPEC section 10);
// only modules under src/data read their field names.

export type ApiErrorBody = { code: string; message: string }

export type Me = { id: string; email: string; name: string; engineVersion: string }

/** The day's disclaimer board (engine `GET /v0/disclaimer`); the wording is the engine's config, and a new version needs a new acceptance. */
export type Disclaimer = { version: string; title: string; points: string[]; accept: string; footer: string; acceptedToday: boolean }

export type DisclaimerAccept = { version: string }

export type DisclaimerAccepted = { acceptedToday: true }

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
  /** A free plan gets the top 5 of each list; these count the rest, which Pro sees (engine, contract section 9). */
  lockedBuy?: number
  lockedSell?: number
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

// The Morning Edge's history (engine `GET /v0/public/edge-history`, no session needed, and `GET /v0/edge/history/{year}`).
// Backtest days were rebuilt later and live days are the lists published before the open; the engine counts
// them apart, a year included, and the UI never adds one to the other.

export type EdgeHistoryKind = 'backtest' | 'live'

export type EdgeHistoryExtreme = { session: string; netBps: number }

/** A run of days after charges. Every field but `sessions` is absent when there are no days; `t` also needs three. */
export type EdgeHistorySummary = {
  sessions: number
  netBps?: number
  totalBps?: number
  t?: number
  winningDays?: number
  best?: EdgeHistoryExtreme
  worst?: EdgeHistoryExtreme
}

export type EdgeHistoryIndex = {
  /** IST, `YYYY-MM-DDTHH:MM:SS`. */
  updatedAt: string
  costBps: number
  /** The first live session. */
  liveFrom: string
  method: string[]
  years: { year: number; backtest: EdgeHistorySummary; live: EdgeHistorySummary }[]
  backtest: EdgeHistorySummary
  live: EdgeHistorySummary
  mock?: true
}

/** A pick's move from the official open to the close, and against the ranked stocks' average, both in percent. */
export type EdgeHistoryPick = { symbol: string; sector?: string; weight?: number; movePct: number; vsAveragePct: number }

export type EdgeHistoryDay = {
  session: string
  kind: EdgeHistoryKind
  /** For a backtest day, the years its model learned from. */
  model?: string
  /** When a live day's lists were published, IST, `YYYY-MM-DDTHH:MM:SS`. */
  madeAt?: string
  grossBps: number
  netBps: number
  /** How far the leaders beat the ranked stocks' average, in bps. */
  buySideBps: number
  /** How far the laggards trailed that average, in bps. */
  sellSideBps: number
  buy: EdgeHistoryPick[]
  sell: EdgeHistoryPick[]
  dropped: GapDrop[]
  market: { niftyPct?: number; averagePct: number; stocks: number; sectors: Record<string, number> }
  report: string[]
  /** A free plan gets each list's top 5 without sector or weight and no report; these count the picks Pro sees beyond them. */
  lockedBuy?: number
  lockedSell?: number
}

export type EdgeHistoryYear = {
  year: number
  costBps: number
  backtest: EdgeHistorySummary
  live: EdgeHistorySummary
  days: EdgeHistoryDay[]
  mock?: true
}

/** One pick's live move since today's open, a fraction capped at +/-0.2; null until it has a price. */
export type EdgeLivePick = { symbol: string; side: 'buy' | 'sell'; move: number | null; ltp: number | null }

/**
 * Today's Morning Edge scored from live prices (engine `GET /v0/edge/live`), unofficial. Moves are fractions
 * since the open and the shares are 0 to 1. While `waiting` is set the scores are absent.
 */
export type EdgeLive = {
  session: string
  asOfT: number
  picks?: number
  priced?: number
  universe?: number
  universePriced?: number
  waiting?: string
  netBps?: number
  leadersMove?: number
  laggardsMove?: number
  average?: number
  leadersBeating?: number
  laggardsLagging?: number
  said?: number
  byPick: EdgeLivePick[]
  lockedBuy?: number
  lockedSell?: number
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

// Market data and paper trading (UI-SPEC 10.3, 10.4; engine schema v0). Prices and money are
// integer paise, times milliseconds since the epoch, UTC.

export type Interval = '1m' | '5m' | '15m' | '1h' | '1d' | '1w'

export type Quote = {
  symbol: string
  ltp: number
  open: number
  high: number
  low: number
  prevClose: number
  volume: number
  bid?: number
  ask?: number
  upperCircuit?: number
  lowerCircuit?: number
  exchT: number
  engineT: number
  /** Not a live trade: a REST quote, or the previous close before the first trade. */
  delayed?: boolean
}

export type Level = { price: number; qty: number; orders: number }

export type Depth = { symbol: string; bids: Level[]; asks: Level[]; totalBidQty: number; totalAskQty: number; t: number }

export type Bar = { t: number; o: number; h: number; l: number; c: number; v: number }

export type Candle = Bar & { symbol: string; interval: Interval; final: boolean }

export type CandleHistory = { symbol: string; interval: Interval; bars: Bar[] }

export type SymbolInfo = { symbol: string; name: string; sector: string; tickSize: number; ltp?: number; prevClose?: number }

export type Page<T> = { items: T[]; next: string | null }

export type Side = 'buy' | 'sell'
export type Product = 'intraday' | 'delivery'
export type OrderKind = 'market' | 'limit' | 'sl' | 'sl-m'
export type Validity = 'day' | 'ioc'
export type OrderStatus = 'working' | 'partial' | 'filled' | 'cancelled' | 'rejected'

export type Order = {
  id: string
  accountId: string
  symbol: string
  side: Side
  product: Product
  kind: OrderKind
  qty: number
  filledQty: number
  price?: number
  trigger?: number
  avgFillPrice?: number
  validity: Validity
  stop?: number
  target?: number
  status: OrderStatus
  reason?: string
  createdT: number
  updatedT: number
}

export type OrderEvent = {
  t: number
  kind: 'placed' | 'modified' | 'triggered' | 'partial' | 'filled' | 'cancelled' | 'rejected'
  qty: number
  filledQty: number
  price?: number
  trigger?: number
  fillQty?: number
  fillPrice?: number
  reason?: string
}

export type OrderDetail = { order: Order; events: OrderEvent[] }

export type Trade = {
  id: string
  orderId: string
  accountId: string
  symbol: string
  side: Side
  product: Product
  qty: number
  price: number
  charges: number
  realisedPnl: number
  t: number
  basis: 'live' | 'delayed_quote' | 'official_eod'
}

export type Position = {
  accountId: string
  symbol: string
  product: Product
  /** Signed: positive long, negative short; zero once closed. */
  qty: number
  avgPrice: number
  ltp: number
  pnl: number
  dayPnl: number
  realisedPnl: number
  stop?: number
  target?: number
  sector?: string
}

export type Holding = {
  accountId: string
  symbol: string
  qty: number
  avgPrice: number
  ltp: number
  pnl: number
  dayChange: number
  sector?: string
}

export type Account = {
  id: string
  name: string
  profile: string
  startingCapital: number
  equity: number
  cash: number
  usedMargin: number
  availableMargin: number
  dayPnl: number
  totalPnl: number
  realisedPnlToday: number
  chargesToday: number
  exposurePct: number
  maxDrawdownPct: number
  tradesTotal: number
  winRatePct?: number
  catchingUp: boolean
}

export type LimitId = 'max_order_value' | 'max_position_value' | 'max_open_positions' | 'daily_loss' | 'max_orders_per_minute'
export type LimitUnit = 'percent' | 'count'

export type RiskLimit = { id: LimitId; name: string; limit: number; unit: LimitUnit }

export type Profile = { id: string; name: string; limits: RiskLimit[] }

export type Charges = { brokerage: number; stt: number; exchange: number; sebi: number; stamp: number; gst: number; ipft: number; total: number }

export type LimitCheck = { id: LimitId; name: string; limit: number; value: number; unit: LimitUnit; pass: boolean; reason?: string }

export type OrderPreview = { value: number; charges: Charges; margin: number; availableCash: number; limits: LimitCheck[] }

export type OrderRequest = {
  accountId: string
  symbol: string
  side: Side
  product: Product
  kind: OrderKind
  qty: number
  price?: number
  trigger?: number
  validity: Validity
  stop?: number
  target?: number
}

export type NewsItem = { id: string; symbol: string; t: number; category: string; headline: string; url: string }

export type FeedState = 'live' | 'stale' | 'reconnecting' | 'down'

export type FeedStatus = { source: string; state: FeedState; lastMsgT: number; msgsPerSec: number; reconnectsToday: number; reason?: string }

export type SessionPhase = 'preopen' | 'open' | 'closed' | 'holiday'

export type Stats = {
  symbol: string
  open?: number
  high?: number
  low?: number
  prevClose?: number
  week52High?: number
  week52Low?: number
  volume?: number
  avgVolume20d?: number
  deliveryPct?: number
  upperCircuit?: number
  lowerCircuit?: number
  marketCap?: number
}

export type Watchlist = { name: string; symbols: string[] }

export type Watchlists = { lists: Watchlist[] }

export type Indicator = { name: string; params: number[] }

export type Layout = { indicators: Indicator[]; drawings: unknown[] }

export type NewAccount = { name: string; startingCapital: number; profile: string }

export type OrderModify = { qty?: number; price?: number; trigger?: number; stop?: number; target?: number }

/** Sets both exits; an absent one is removed. */
export type PositionModify = { product: Product; stop?: number; target?: number }

export type Mover = { symbol: string; ltp: number; changePct: number; value: number }

export type SectorTile = { sector: string; value: number; changePct: number; stocks: Mover[] }

export type Breadth = { advances: number; declines: number; unchanged: number; week52Highs: number; week52Lows: number }

export type Markets = {
  t: number
  /** Symbols the engine is streaming; every figure covers only them. */
  universe: number
  indices: Quote[]
  breadth: Breadth
  sectors: SectorTile[]
  gainers: Mover[]
  losers: Mover[]
  mostActive: Mover[]
}

export type Point = { t: number; value: number }

export type SectorWeight = { sector: string; pct: number }

export type LimitState = 'ok' | 'near' | 'blocked'

export type LimitUsage = { id: LimitId; name: string; limit: number; value: number; unit: LimitUnit; state: LimitState }

export type PortfolioRange = '1w' | '1m' | '3m' | '1y' | 'all'

export type Portfolio = {
  accountId: string
  range: PortfolioRange
  equity: Point[]
  /** NIFTY 50 closes over the same range, for the UI to rebase. */
  nifty: Point[]
  allocation: SectorWeight[]
  limits: LimitUsage[]
}

/** Percentiles are the upper bound of a power-of-two bucket, in nanoseconds. */
export type Latency = { count: number; p50Ns?: number; p99Ns?: number }

export type CoreRun = { symbol: string; t: number; ms: number }

/** The engine's live timings since it started, and core's state (engine `GET /v0/pipeline`). */
export type Pipeline = {
  t: number
  inputs: number
  clients: number
  tick: Latency
  order: Latency
  feedLag: Latency
  flush: Latency
  ledger: Latency
  core: { running: boolean; last?: CoreRun }
}

export type EdgeScore = {
  session: string
  t: number
  official: false
  netBps?: number
  buysMovePct?: number
  sellsMovePct?: number
  averageMovePct?: number
  buysBeat?: number
  sellsLagged?: number
  unpriced: number
}

export type Msg =
  | { type: 'pong'; t: number; serverT: number }
  | ({ type: 'quote' } & Quote)
  | ({ type: 'depth' } & Depth)
  | ({ type: 'candle' } & Candle)
  | { type: 'order'; order: Order }
  | { type: 'position'; position: Position }
  | { type: 'holding'; holding: Holding }
  | { type: 'account'; account: Account }
  | { type: 'reset'; accountId: string }
  | { type: 'news'; item: NewsItem }
  | { type: 'feed'; feed: FeedStatus }
  | { type: 'session'; phase: SessionPhase; nextChange: number }
  | { type: 'edge'; edge: EdgeDay }
  | { type: 'alert'; alert: Alert }
  | { type: 'edge_score'; score: EdgeScore }
  | { type: 'snapshot'; topics: string[]; items: Msg[] }
  | { type: 'error'; code: string; message: string }

// The Strategy Builder (engine `/v0/strategies/check` and `/v0/strategies/backtest`): a rule a
// person writes, explained and backtested by polarbear-core. Days are "YYYY-MM-DD".

export type StrategySide = 'long' | 'short'

/** All but name and entry are optional on input; core fills its defaults and echoes the full rule. */
export type StrategyRule = {
  name: string
  /** The rule language, e.g. "close > sma(close, 200) and rsi(2) < 10". */
  entry: string
  side?: StrategySide
  product?: Product
  /** The N most traded stocks at the time. */
  universeTop?: number
  holdDays?: number
  stopPct?: number
  targetPct?: number
  rank?: string
  /** Positions at a time. */
  slots?: number
  capital?: number
  since?: string
  until?: string
}

export type StrategyRequest = { rule: StrategyRule }

/** `spent`: the credits a drafted rule cost, on a draft (contract section 10). */
export type StrategyCheck = { plain: string; rule: StrategyRule; spent?: number }

/** With no trades only `trades` is sent; any stat that cannot be computed is left out. */
export type TradeStats = {
  trades: number
  netBps?: number
  grossBps?: number
  costBps?: number
  t?: number
  /** 0 to 1. */
  hitRate?: number
  avgWinBps?: number
  avgLossBps?: number
  costsPaid?: number
}

export type EquityStats = {
  totalReturnPct?: number
  annualReturnPct?: number
  sharpe?: number
  maxDrawdownPct?: number
  longestDrawdownSessions?: number
  sessions?: number
}

export type StrategyYear = { year: number; trades: number; netBps?: number; net: number }

export type ExitReason = 'stop' | 'stop gap' | 'target' | 'target gap' | 'close' | 'before corporate event' | 'end of test'

export type StrategyTrade = {
  symbol: string
  entryDay: string
  exitDay: string
  side: StrategySide
  qty: number
  entry: number
  exit: number
  costs: number
  net: number
  netBps: number
  reason: ExitReason
}

/** A market fall of 10% or more, from its peak to its low. */
export type StressEpisode = {
  market: 'NIFTY 50' | 'Nasdaq' | 'Hang Seng' | 'S&P 500'
  /** The peak. */
  from: string
  /** The low. */
  to: string
  marketFallPct: number
  /** The NIFTY 50's move over the same days. */
  niftyPct?: number
  /** On the account's value at the start of the episode. */
  strategyReturnPct: number
  /** Entered during the episode. */
  trades: number
}

export type StrategyReport = {
  rule: StrategyRule
  plain: string
  verdict: string
  source: string
  overall: TradeStats
  equity: EquityStats
  /** 0 to 1: the chance the Sharpe is real after the number of rules tried. */
  deflatedSharpe?: number
  /** Shaped to 2024, checked on 2025, unseen 2026. */
  periods: { shaped: TradeStats; checked: TradeStats; unseen: TradeStats }
  years: StrategyYear[]
  skipped: { noSlot: number; tooLarge: number; notTraded: number; tooSmall: number }
  checks: {
    oneSessionLate: TradeStats
    liquidity?: { moreTraded: TradeStats; lessTraded: TradeStats }
    /** By the NIFTY 50's 20-day move: above +3%, between, below -3%. */
    mood?: { up: TradeStats; sideways: TradeStats; down: TradeStats }
  }
  /** Every market fall of 10% or more since 2016 in the data, oldest first. */
  stress: StressEpisode[]
  equityCurve: { day: string; equity: number }[]
  /** Newest first. */
  recentTrades: StrategyTrade[]
}

// polarbear-core's strategy library (engine `/v0/strategies/library`): classic setups it tested like a
// backtest, kept only if they pass a false discovery test to 2024 and make money in 2025 and 2026.

export type StrategySetup = {
  rule: StrategyRule
  plain: string
  verdict: string
  overall: TradeStats
  periods: StrategyReport['periods']
  maxDrawdownPct?: number
  /** Passed the false discovery test on the shaped years, to 2024. */
  discovered: boolean
  /** Discovered, and profitable after charges in 2025 and in 2026. */
  survives: boolean
}

export type StrategyLibrary = {
  /** Local time as core wrote it. */
  generatedAt: string
  /** The false discovery rate of the test, 0 to 1. */
  fdr: number
  tried: number
  discovered: number
  survivors: number
  /** Strongest first by the shaped years' t. */
  setups: StrategySetup[]
}

// polarbear-core's research brain (engine `/v0/strategies/draft` and `/v0/ask`): it writes a rule from
// an idea in English, and answers questions only from NSE data its tools can check.

export type StrategyDraftRequest = { idea: string; thinking?: boolean }

export type AskRequest = { question: string; thinking?: boolean }

/** `url` is set on a news article the answer cites. */
export type AskSource = { tool: string; source: string; from?: string; to?: string; url?: string }

export type AskChart = { title: string; points: { day: string; value: number }[] }

/** Exactly one of answer or declined is sent. */
export type AskAnswer = {
  /** Every figure in it was checked against the data. */
  answer?: string
  /** Why the answer is not shown. */
  declined?: string
  sources: AskSource[]
  charts: AskChart[]
  /** The latest NSE session in the data. */
  dataThrough: string
  /** The credits the question cost (contract section 10). */
  spent?: number
}

// polarbear-core's trading agent (engine `/v0/agent/days`): its journal of each session it ran, as
// core wrote it. Money is paise; every field but session and account may be absent.

export type AgentDaySummary = {
  session: string
  /** Why the agent did not trade that day. */
  skipped?: string
  /** How many orders the agent sent. */
  orders: number
  dayPnl?: number
}

/** An order that never filled has only `fills` in its outcome. */
export type AgentOrder = {
  symbol: string
  side: Side
  qty: number
  /** The price the order was sized at. */
  price: number
  sector: string
  /** The Morning Edge's calibrated chance, 0 to 1. */
  chance: number
  /** Share of its side's money. */
  weight: number
  /** Place on its side's list, from 1. */
  rank: number
  orderId?: string
  status?: string
  /** Why the order was not placed. */
  error?: string
  outcome?: { fills: number; realisedPnl?: number; charges?: number; net?: number }
}

export type AgentDay = {
  session: string
  account: string
  accountId?: string
  skipped?: string
  equity?: number
  peak?: number
  capital?: number
  /** 1 full, 0.5 half, 0 stopped. */
  size?: number
  maxNames?: number
  edgeModel?: string
  gapCheck?: string
  /** The AI brain's pre-open note, every figure checked by core; advisory, it cannot change the plan. */
  brainNote?: string
  /** Why there is no brain note. */
  brainNoteSkipped?: string
  /** Why each pick was not traded, by symbol. */
  leftOut?: Record<string, string>
  late?: string
  orders?: AgentOrder[]
  /** The day's loss limit was hit and these positions were closed; `at` is as core wrote it. */
  lossStop?: { at: string; dayPnl: number; closed: string[] }
  close?: { equity: number; dayPnl: number; chargesToday: number }
}

/** One budget the agent trades at, on its own paper account (engine `/v0/agent/agents`). The original agent is `main`. */
export type AgentConfig = { id: string; name: string; capital: number }

export type AgentConfigs = { items: AgentConfig[] }

/** The platform's one list of agents; only its owner may change it. `public`: whether the caller may watch them live. */
export type AgentList = AgentConfigs & { editable: boolean; public: boolean }

export type AgentPosition = { symbol: string; qty: number; avgPrice: number; ltp: number; pnl: number }

/** An agent's paper account today (engine `GET /v0/agent/accounts`). Money is paise. */
export type AgentAccount = {
  agentId: string
  name: string
  capital: number
  accountId: string
  equity: number
  dayPnl: number
  chargesToday: number
  openPositions: number
  ordersPlaced: number
  ordersFilled: number
  positions: AgentPosition[]
}

export type AgentAccounts = { items: AgentAccount[]; asOfT: number }

// Trade review (engine `POST /v0/trades/analyse`): core reads a broker's tradebook CSV in memory, matches its
// fills into round trips, stocks, futures and options, and prices each at the engine's Indian charges. Nothing is
// stored. Money is paise.

export type TradeCheckRequest = { name: string; text: string }

export type TradeFinding = { id: string; tone: 'good' | 'warning' | 'info'; text: string }

export type TradeSegment = 'equity' | 'futures' | 'options'

/** `delivery` is a stock held overnight, `overnight` a future or option held overnight; not the paper venue's `Product`. */
export type TradeProduct = 'intraday' | 'delivery' | 'overnight'

/** One underlying in one segment. */
export type TradeSymbol = { symbol: string; segment: TradeSegment; trades: number; netPnl: number; winRate: number }

export type CheckedTrade = {
  /** The stock, or the contract in words, such as `NIFTY 25 Aug 2026 24150 PE`. */
  symbol: string
  underlying: string
  segment: TradeSegment
  /** `YYYY-MM-DD`; null for a stock, or a contract whose day the file does not give. */
  expiry: string | null
  /** Held to expiry and closed at its settlement price. */
  expired: boolean
  product: TradeProduct
  side: 'long' | 'short'
  qty: number
  entryAt: string
  exitAt: string
  entryPrice: number
  exitPrice: number
  grossPnl: number
  charges: number
  netPnl: number
}

/** The period read without one costly habit's trades. */
export type TradeWhatIf = { id: string; label: string; trades: number; netPnl: number; netPnlWithout: number }

/** `month` is `YYYY-MM`, the month the trades closed in; `winRate` 0 to 1. */
export type TradeMonth = { month: string; trades: number; grossPnl: number; charges: number; netPnl: number; winRate: number }

export type TradeReport = {
  /** `Zerodha`, `Upstox`, `Angel One`, `Dhan`, `Groww` or `Columns by name`. */
  broker: string | null
  from: string
  to: string
  /** Rows read. */
  fills: number
  roundTrips: number
  /** Positions still open at the end of the file, not scored. */
  open: number
  summary: {
    grossPnl: number
    charges: number
    netPnl: number
    winRate: number
    avgWin: number
    avgLoss: number
    payoff: number | null
    chargesShareOfGross: number | null
    tradesPerDay: number
    intradayShare: number
  }
  holding: { winnersMedianMinutes: number | null; losersMedianMinutes: number | null }
  findings: TradeFinding[]
  /** At most 20. */
  bySymbol: TradeSymbol[]
  /** At most 500, newest first. */
  trades: CheckedTrade[]
  /** At most 50. */
  skipped: { row: number; reason: string }[]
  /** Each costly habit found, with what its trades made. Empty without Pro's `fullTradeCheck`. */
  whatIf: TradeWhatIf[]
  /** Oldest first. Empty without Pro's `fullTradeCheck`. */
  byMonth: TradeMonth[]
  /** What every costly habit's trades made together after charges, each trade counted once; null when none was found. Sent on every plan. */
  whatIfNetPnl: number | null
  /** Without Pro's `fullTradeCheck`: the costly habits found beyond those in `findings`. */
  locked?: { findings: number }
}

// Platform polish (UI-SPEC revision J): plans and credits, the onboarding profile and the public charges
// calculator, as the engine's platform contract fixes them. Credits are whole numbers, money whole paise and
// times milliseconds since the epoch.

export type PlanId = 'free' | 'pro_monthly'

/** What a plan unlocks beyond its credits (contract section 9). */
export type Feature = 'deepThinking' | 'fullPredictions' | 'liveAlerts' | 'liveAgents' | 'fullTradeCheck'

export type Plan = {
  id: PlanId
  name: string
  pricePaise: number
  interval: 'month' | null
  monthlyCredits: number
  signupCredits: number | null
  /** False for every paid plan while payments are closed. */
  available: boolean
  features: Feature[]
  limits: PlanLimits
}

export type PlanLimits = { watchlists: number; symbolsPerList: number }

export type CreditPack = { id: string; name: string; pricePaise: number; credits: number }

/** What a brain request usually costs, from the plans config: it is paid by effort (contract section 10). */
export type CostRange = { min: number; max: number }

/**
 * Credits each action costs the caller now (contract sections 9 and 10): questions and drafts are paid by effort and
 * show a range; backtests and Trade reviews are fixed on every plan. Members never see these (D-69); whether the caller
 * may think deeply is in `features`.
 */
export type CreditCosts = {
  ask: CostRange
  askThinking: CostRange
  draft: CostRange
  draftThinking: CostRange
  backtest: number
  tradeCheck: number
  /** The first Trade review ever is free for everyone (the hook). */
  firstTradeCheckFree: boolean
  /** Whether the next Research Desk question thinks deeply on any plan, each account's one taste of it. */
  firstQuestionDeep: boolean
}

/** What comes back on use and how much a day may use. */
export type UsageRules = { bonusEvery: number; bonusCredits: number; bonusDays: number; dailyCap: number }

export type CreditReason = 'signup' | 'monthly' | 'spend' | 'refund' | 'purchase' | 'subscription' | 'bonus' | 'expire' | 'gift'

export type CreditItem = { t: number; delta: number; reason: CreditReason; detail: string }

/** Engine `GET /v0/billing`. */
export type Billing = {
  plan: PlanId
  status: 'active' | 'cancelled' | 'halted' | 'none'
  periodEndT: number | null
  cancelAtPeriodEnd: boolean
  balance: number
  monthlyGrant: number
  /** `YYYY-MM-DD`, when the paid period ends and the next one's credits come; null on free or a plan set to end. */
  nextGrantAt: string | null
  /** `YYYY-MM-DD`, when the credits run out at the last 7 days' pace; null with no use in them. */
  runsOutAt: string | null
  costs: CreditCosts
  usage: UsageRules
  plans: Plan[]
  packs: CreditPack[]
  paymentsOpen: boolean
  /** What the caller's plan unlocks. */
  features: Feature[]
  limits: PlanLimits
  history: Page<CreditItem>
  /** The signup credits wait for a verified phone (engine with an SMS provider); the balance is 0 meanwhile. */
  trialPending: boolean
}

/** `POST /v0/billing/checkout`: a paid plan, or a credit pack. */
export type CheckoutItem = { plan: Exclude<PlanId, 'free'> } | { pack: string }

/** The checkout's answer: what Razorpay Checkout needs to take a pack's payment on its order or start Pro's subscription. */
export type Checkout = {
  checkoutId: string
  kind: 'payment' | 'subscription'
  keyId: string
  /** A pack's order. */
  orderId?: string
  /** Pro's subscription. */
  subscriptionId?: string
  /** In paise, as Checkout takes it. */
  amount: number
  currency: string
  description: string
  prefill: { name: string; email: string }
  /** Test keys: Checkout takes test cards and nothing is charged. */
  testMode: boolean
}

/** `POST /v0/me/phone`'s 202: how long the code lasts and when a new one may be asked for. */
export type PhoneCodeSent = { expiresInSeconds: number; resendInSeconds: number }
/** `POST /v0/me/phone/verify`'s 200: the credits granted and the balance after. */
export type PhoneVerified = { credits: number; balance: number }

/** A Pro feature asked for on a free plan (contract section 8). */
export type PlanRequired = ApiErrorBody & { code: 'plan_required'; feature: Feature }

/** The agents' live routes without `liveAgents`: what Pro would show, counted, with nothing about any stock. */
export type AgentsLocked = PlanRequired & { agents: number; ordersToday: number }

/** Engine `GET /v0/public/plans`, no session. */
export type PublicPlans = { plans: Plan[]; packs: CreditPack[]; costs: CreditCosts; usage: UsageRules }

/** A spending route's 402. */
export type PaymentRequired = ApiErrorBody & { code: 'payment_required'; balance: number; cost: number }

export type TradesKind = 'intraday' | 'delivery' | 'both'
export type Experience = 'new' | 'some' | 'experienced'
export type FirstWant = 'trade_check' | 'strategy' | 'research' | 'predictions'

/** Engine `GET` and `PUT /v0/me/profile`: the onboarding answers. */
export type MeProfile = { trades: TradesKind | null; experience: Experience | null; firstWant: FirstWant | null; onboarded: boolean }

export type ChargeLineId = 'brokerage' | 'stt' | 'exchange' | 'sebi' | 'stamp' | 'gst'

/** Engine `GET /v0/public/charges`: one round trip priced by the engine's charges model. */
export type ChargesQuote = {
  product: 'intraday' | 'delivery'
  buyValue: number
  sellValue: number
  gross: number
  /** `exchange` includes NSE's IPFT. */
  lines: { id: ChargeLineId; label: string; amount: number }[]
  charges: number
  net: number
  /** charges / buyValue x 100. */
  breakevenPct: number
}

/** One question the person asked lately, as PolarBear remembers it (contract section 10). */
export type MemoryQuestion = { t: number; question: string; topic: string }

/** A Trade review as remembered: never the file, only its span and result. Money is paise; `winRate` 0 to 1. */
export type MemoryTradeCheck = { t: number; broker: string | null; from: string; to: string; roundTrips: number; netPnl: number; winRate: number }

/**
 * Engine `GET /v0/me/memory`: what PolarBear remembers about the person, so they can see it, each list newest first.
 * Only non-identifying facts. `DELETE /v0/me/memory` (204) clears the questions, strategies and trade checks; the
 * profile and watchlists stay.
 */
export type Memory = {
  profile: Pick<MeProfile, 'trades' | 'experience' | 'firstWant'>
  /** Up to 30 symbols from the watchlists. */
  watchlist: string[]
  /** The last 5 rules the person backtested, in plain words. */
  strategies: { t: number; plain: string }[]
  questions: MemoryQuestion[]
  tradeChecks: MemoryTradeCheck[]
}

/** Engine `GET` and `PUT /v0/me/email-prefs`: product news, off until the person turns it on; account emails always come. */
export type EmailPrefs = { news: boolean }

// The owner's analytics (engine `GET /v0/admin/analytics`), for PB_ADMIN_EMAILS alone; anyone else gets a 404.
// The counts leave out the team (admins and the agent's owner); the user list keeps them, marked `team`.

/** Today in IST, the last 7 and 30 days, and all time. */
export type AdminWindow = { today: number; week: number; month: number; total: number }

export type AdminFunnelStep = { step: string; users: number }

export type AdminUser = {
  id: string
  name: string
  email: string
  joinedT: number
  lastSignInT?: number
  /** The newest subscription's plan, such as `pro_monthly`. */
  plan?: string
  planStatus?: string
  planEndsT?: number
  /** The newest subscription is one an admin gave, which the admin page can end. */
  planGift: boolean
  /** The credits held now. */
  balance: number
  phoneVerified: boolean
  team: boolean
  paperOrders: number
  paperTrades: number
  /** Paper equity at the last close less starting capital: after charges. */
  paperPnl?: number
  tradeChecks: number
  creditsUsed: number
  paidPaise: number
}

export type AdminPayment = { email: string; item: string; amountPaise: number; createdT: number; paidT?: number }

export type AdminAnalytics = {
  t: number
  signups: AdminWindow
  signIns: AdminWindow
  paperOrders: AdminWindow
  tradeChecks: AdminWindow
  revenuePaise: AdminWindow
  paying: number
  funnel: AdminFunnelStep[]
  users: AdminUser[]
  payments: AdminPayment[]
}

export type AdminAccount = { name: string; profile: string; startingCapital: number; equity?: number; createdT: number }

export type AdminOrder = {
  account: string
  symbol: string
  side: string
  product: string
  kind: string
  qty: number
  filledQty: number
  avgFillPrice?: number
  status: string
  createdT: number
}

export type AdminUse = { what: string; count: number; credits: number }

export type AdminUserDetail = {
  user: AdminUser
  accounts: AdminAccount[]
  orders: AdminOrder[]
  uses: AdminUse[]
  /** When the latest 20 Trade reviews ran, newest first. */
  tradeChecks: number[]
  payments: AdminPayment[]
}

/** Which of the owner's pages this session may open (engine `GET /v0/admin/access`). */
export type AdminAccess = { analytics: boolean; desk: boolean }

/** `GET` and `PUT /v0/admin/shared-login`: the admin's shared login ID, null when they have none. */
export type SharedLogin = { id: string | null }

/** `PUT /v0/admin/shared-login`: an ID of 3 to 32 of a-z, 0-9, `.`, `_`, `-` and a password of 12 to 128 characters. */
export type SharedLoginRequest = { id: string; password: string }

/** One order the live day sent to Fyers (or, in shadow, worked out): core's journal, rupees as Fyers takes them. */
export type LiveOrder = {
  symbol: string
  side: 'buy' | 'sell'
  qty: number
  limit: number
  tag: string
  ok?: boolean
  id?: string | null
  code?: number | null
  message?: string | null
  unsure?: boolean
  shadow?: boolean
}

/** The live day as core keeps it; null fields are what the day has not reached. */
export type LiveDay = {
  day: string
  mode: string
  reason: string | null
  balance: number | null
  tier: string | null
  tier_name: string | null
  tier_capital: number | null
  scale: number | null
  orders: LiveOrder[]
  skipped: { symbol: string; why: string }[]
  swept: boolean
  stopped: string | null
  pnl: number | null
  squared_off: boolean
  updated: string
}

/** Fyers' own position and order rows, as its API v3 gives them. */
export type FyersPosition = { symbol: string; netQty: number; netAvg: number; ltp: number; pl: number }
export type FyersOrder = {
  id: string
  symbol: string
  side: number
  qty: number
  filledQty: number
  limitPrice: number
  tradedPrice: number
  status: number
  message?: string
  orderTag?: string
}

export type LiveBrokerId = 'fyers' | 'zerodha'

/** One broker's live day as core reports it. Zerodha's account comes in Fyers' row shapes, under the same `fyers` key. */
export type LiveBroker = {
  configured: boolean
  connected: boolean
  connectedUntil: string | null
  /** Stopped from the admin page for the rest of today; each broker stops on its own. */
  stopRequested: boolean
  journal: ({ t: string; kind: string } & Record<string, unknown>)[]
  today: LiveDay | null
  fyers: { balance: number; positions: FyersPosition[]; overall: { pl_total?: number; count_open?: number }; orders: FyersOrder[] } | null
  fyersError?: string
}

/** `GET /v0/admin/live`: the owner's live trading, Fyers at the top level and Zerodha (once core reports it) beside it. */
export type LiveStatus = LiveBroker & {
  day: string
  mode: 'off' | 'shadow' | 'live'
  lossStop: number
  zerodha?: LiveBroker
}

export type LiveTestOrder = {
  order: { symbol: string; qty: number; limitPrice: number }
  lastPrice: number
  placed: { s: string; code?: number; message?: string; id?: string }
  cancelled: { s: string; code?: number; message?: string } | null
}

export type LiveStop = { stopped: boolean; broker: LiveBrokerId; why?: string }

/** `POST /v0/admin/users/{id}/plan`: a paid plan free for `days`, or `free` to end the plans admins gave. */
export type AdminPlanRequest = { plan: PlanId; days?: number }

/** `POST /v0/admin/users/{id}/credits`: credits that never end. */
export type AdminCreditsRequest = { credits: number }

// The call desk (engine `POST /v0/desk/*`, for admins and PB_DESK_EMAILS): core's answers passed through. Prices are
// rupees with paise as decimals and times epoch milliseconds, as core writes them, not the engine's integer paise.

export type DeskOption = { token: string; symbol: string; strike: number; kind: 'CE' | 'PE'; lot: number; ltp: number | null }

export type DeskContracts = { underlying: string; spot: number; at: number; atm: number; expiries: string[]; expiry: string; options: DeskOption[] }

export type DeskScriptId = 'orb' | 'morning' | 'vwap' | 'manual'

export type DeskMoney = { gross: number; charges: number; net: number }

export type DeskTarget = {
  label: string
  fraction: number
  price: number
  money: DeskMoney
  rewardToRisk: number | null
  /** Index points the target needs at the option's delta; null outside market hours. */
  indexPoints: number | null
  reach: string | null
}

export type DeskReview = {
  risk: DeskMoney
  stopFraction: number
  targets: DeskTarget[]
  impliedVol: number | null
  delta: number | null
  sigmaPoints: number | null
  hoursToExpiry: number
  notes: string[]
}

export type DeskExit = { label: string; exit: number; how: 'target' | 'stop' | 'time' | 'open'; money: DeskMoney }

export type DeskOutcome =
  | { filled: false }
  | {
      filled: true
      filledAt: number
      fill: number
      hits: { label: string; at: number }[]
      stoppedAt: number | null
      highAfter: number | null
      lowAfter: number | null
      bestRun: number | null
      worstDip: number | null
      exits: DeskExit[]
      bestExit: string | null
    }

/** [time, open, high, low, close, volume] of a 3-minute bar. */
export type DeskBar = [number, number, number, number, number, number]

export type DeskCall = {
  contract: { token: string; symbol: string; expiry: string; strike: number; kind: 'CE' | 'PE'; lot: number }
  session: string
  live: boolean
  at: number
  spot: number | null
  ltp: number | null
  bid: number | null
  ask: number | null
  script: { id: DeskScriptId; name: string; rule: string }
  lots: number
  bars: DeskBar[]
  plan: { entry: number; stop: number; liveFrom: number; atClose: boolean; why: string } | null
  waiting?: string
  levels?: { label: string; fraction: number; price: number }[]
  review?: DeskReview
  outcome?: DeskOutcome
  last?: { price: number | null; at: number | null }
}

export type DeskCallRequest = {
  token: string
  script: DeskScriptId
  stopPct: number
  lots: number
  entry?: number
  stop?: number
  calledAt?: string
}

export type DeskScriptScore = {
  id: Exclude<DeskScriptId, 'manual'>
  name: string
  rule: string
  tested: number
  filled: number
  stopFirstRate: number | null
  levels: { label: string; hitRate: number | null; averageNet: number | null; totalNet: number | null }[]
  bestLevel: string | null
  bestAverageNet: number | null
}

export type DeskTrade = {
  script: string
  session: string
  symbol: string
  kind: 'CE' | 'PE'
  expiry: string
  filled: boolean
  entry?: number
  fill?: number
  filledAt?: number
  hits?: string[]
  stopped?: boolean
  stoppedFirst?: boolean
  netPerLot?: Record<string, number>
}

export type DeskBacktest = { stopPct: number; sessions: number; scripts: DeskScriptScore[]; trades: DeskTrade[]; skipped: { session: string; reason: string }[]; note: string }
