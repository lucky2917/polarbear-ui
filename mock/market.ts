// A synthetic market for the cockpit in development and screenshots (UI-SPEC 10.6): seeded random walks for
// the indices and a starter set of symbols, depth around each price, history bars and a session clock. Only
// sessions signed in with `?market=open` or `?market=closed` see it; every other session keeps the quiet mock
// that CI's tests expect. Mock data: every price here is invented.

import type { Bar, Breadth, Depth, Interval, Markets, Mover, Quote } from '../src/data/contract.ts'

export type MarketMode = 'open' | 'closed'

const TICK_PAISE = 5
const MINUTE = 60_000
const DAY = 86_400_000
const IST = 19_800_000
const SESSION_MINUTES = 375
// Mid-session in open mode: the clock reads "2h 14m to close".
const OPEN_FOR = (SESSION_MINUTES - (2 * 60 + 14)) * MINUTE
const DAILY_BARS = 160

// Rough levels so screenshots read like an NSE day; the walk moves them from here.
const BASE: Record<string, number> = {
  'NIFTY 50': 24_180, 'NIFTY BANK': 52_340, SENSEX: 79_620, 'INDIA VIX': 13.6,
  RELIANCE: 1_178, HDFCBANK: 1_722, ICICIBANK: 1_266, INFY: 1_496, TCS: 3_052, SBIN: 816, BHARTIARTL: 1_684,
  ITC: 412, LT: 3_598, AXISBANK: 1_148, CIPLA: 1_512, HINDALCO: 702, ONGC: 248, TECHM: 1_604, HCLTECH: 1_788,
  EICHERMOT: 4_920, 'M&M': 2_990, BAJAJFINSV: 1_870, GAIL: 198, IOC: 141, DMART: 4_110, KOTAKBANK: 1_744,
  MARUTI: 11_420, SUNPHARMA: 1_802, TATASTEEL: 151, WIPRO: 296, ADANIENT: 2_402, ULTRACEMCO: 11_260,
}

/** A small fast PRNG so the same seed gives the same walk. */
function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const snap = (paise: number) => Math.max(TICK_PAISE, Math.round(paise / TICK_PAISE) * TICK_PAISE)

type Live = { prevClose: number; open: number; high: number; low: number; ltp: number; volume: number; t: number }

/** The 09:15 IST open of the day `t` falls in. */
function sessionStartOf(t: number): number {
  const istDay = Math.floor((t + IST) / DAY) * DAY - IST
  return istDay + (9 * 60 + 15) * MINUTE
}

/** The session's open: in open mode it began `OPEN_FOR` ago; closed, it was the last full day. */
function sessionStart(mode: MarketMode, now: number): number {
  if (mode === 'open') return now - OPEN_FOR
  const istDay = Math.floor((now + IST) / DAY) * DAY - IST
  return istDay + (9 * 60 + 15) * MINUTE - (now - istDay < 15.5 * 60 * MINUTE ? DAY : 0)
}

export class Market {
  private live = new Map<string, Live>()
  private random = mulberry(42)
  private now = Date.now()

  private base(symbol: string): number {
    const rupees = BASE[symbol] ?? 100 + (Math.abs(hash(symbol)) % 3_900)
    return Math.round(rupees * 100)
  }

  /**
   * Intraday bars at `interval`: the last two full sessions and today's so far (the whole last session when
   * closed), all aggregated from one 1-minute walk so every interval and the quote agree.
   */
  bars(symbol: string, interval: Interval, mode: MarketMode): Bar[] {
    const step = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '1d': 0, '1w': 0 }[interval]
    if (step === 0) return this.daily(symbol, interval === '1w' ? 5 : 1)
    const minutes = this.minuteBars(symbol, mode)
    if (step === 1) return minutes
    const out: Bar[] = []
    for (const b of minutes) {
      const last = out.at(-1)
      const slot = b.t - (((b.t - sessionStartOf(b.t)) / MINUTE) % step) * MINUTE
      if (last && last.t === slot) {
        last.h = Math.max(last.h, b.h)
        last.l = Math.min(last.l, b.l)
        last.c = b.c
        last.v += b.v
      } else out.push({ ...b, t: slot })
    }
    return out
  }

  private minutes = new Map<string, Bar[]>()

  private minuteBars(symbol: string, mode: MarketMode): Bar[] {
    const key = `${symbol}|${mode}`
    const cached = this.minutes.get(key)
    if (cached) return cached
    const random = mulberry(hash(symbol))
    const today = sessionStart(mode, this.now)
    const volatility = symbol === 'INDIA VIX' ? 0.004 : 0.0011
    const daily = this.daily(symbol, 1)
    const out: Bar[] = []
    for (const back of [2, 1, 0]) {
      const start = today - back * DAY
      const end = back === 0 && mode === 'open' ? this.now : start + SESSION_MINUTES * MINUTE
      let price = back === 0 ? this.prevClose(symbol) : daily.at(-1 - back)?.o ?? this.prevClose(symbol)
      for (let t = start; t < end; t += MINUTE) {
        const o = price
        const c = snap(o * (1 + (random() - 0.495) * volatility * 2))
        const h = snap(Math.max(o, c) * (1 + random() * volatility * 0.5))
        const l = snap(Math.min(o, c) * (1 - random() * volatility * 0.5))
        out.push({ t, o, h, l, c, v: Math.round(800 + random() * 9_000) })
        price = c
      }
    }
    this.minutes.set(key, out)
    return out
  }

  private daily(symbol: string, span: number): Bar[] {
    const random = mulberry(hash(`${symbol}|daily`))
    const today = Math.floor((this.now + IST) / DAY) * DAY - IST
    const out: Bar[] = []
    let price = Math.round(this.base(symbol) * (0.82 + random() * 0.2))
    for (let i = DAILY_BARS; i > 0; i -= span) {
      const o = price
      const c = snap(o * (1 + (random() - 0.48) * 0.03 * Math.sqrt(span)))
      out.push({ t: today - i * DAY + 9.25 * 3_600_000, o, h: snap(Math.max(o, c) * (1 + random() * 0.012)), l: snap(Math.min(o, c) * (1 - random() * 0.012)), c, v: Math.round(1e6 + random() * 9e6) })
      price = c
    }
    return out
  }

  /** The close the daily walk ended on yesterday, so intraday bars and quotes start from it. */
  prevClose(symbol: string): number {
    return this.daily(symbol, 1).at(-1)!.c
  }

  quote(symbol: string, mode: MarketMode): Quote {
    let live = this.live.get(symbol)
    if (!live) {
      const all = this.bars(symbol, '1m', mode)
      const start = sessionStart(mode, this.now)
      const bars = all.filter((b) => b.t >= start)
      const last = bars.at(-1)
      const prevClose = this.prevClose(symbol)
      live = {
        prevClose,
        open: bars[0]?.o ?? prevClose,
        high: Math.max(...bars.map((b) => b.h), prevClose),
        low: Math.min(...bars.map((b) => b.l), prevClose),
        ltp: last?.c ?? prevClose,
        volume: bars.reduce((sum, b) => sum + b.v, 0),
        t: this.now,
      }
      this.live.set(symbol, live)
    }
    return { symbol, ...live, bid: live.ltp - TICK_PAISE, ask: live.ltp + TICK_PAISE, exchT: live.t, engineT: mode === 'open' ? live.t : this.now }
  }

  /** Moves a few prices one step of their walk; returns the symbols that changed. */
  tick(symbols: string[], now: number): string[] {
    this.now = now
    const moved: string[] = []
    for (const symbol of symbols) {
      if (this.random() > 0.45) continue
      const live = this.live.get(symbol)
      if (!live) continue
      const vix = symbol === 'INDIA VIX'
      live.ltp = snap(live.ltp * (1 + (this.random() - 0.5) * (vix ? 0.003 : 0.0009)))
      live.high = Math.max(live.high, live.ltp)
      live.low = Math.min(live.low, live.ltp)
      live.volume += Math.round(this.random() * 4_000)
      live.t = now
      moved.push(symbol)
    }
    return moved
  }

  depth(symbol: string, mode: MarketMode): Depth {
    const q = this.quote(symbol, mode)
    const random = mulberry(hash(symbol) + Math.floor(this.now / 2_000))
    const level = (price: number) => ({ price, qty: Math.round(50 + random() * 2_400), orders: Math.round(1 + random() * 30) })
    const bids = [0, 1, 2, 3, 4].map((i) => level(q.bid! - i * TICK_PAISE))
    const asks = [0, 1, 2, 3, 4].map((i) => level(q.ask! + i * TICK_PAISE))
    const total = (levels: { qty: number }[]) => levels.reduce((sum, l) => sum + l.qty, 0) * 12
    return { symbol, bids, asks, totalBidQty: total(bids), totalAskQty: total(asks), t: this.now }
  }

  markets(symbols: string[], indices: string[], mode: MarketMode): Markets {
    const quotes = symbols.map((s) => this.quote(s, mode))
    const move = (q: Quote) => ((q.ltp - q.prevClose) / q.prevClose) * 100
    const breadth: Breadth = {
      advances: quotes.filter((q) => q.ltp > q.prevClose).length,
      declines: quotes.filter((q) => q.ltp < q.prevClose).length,
      unchanged: quotes.filter((q) => q.ltp === q.prevClose).length,
      week52Highs: 0,
      week52Lows: 0,
    }
    const movers: Mover[] = quotes.map((q) => ({ symbol: q.symbol, ltp: q.ltp, changePct: move(q), value: q.ltp * q.volume }))
    const by = (f: (a: Mover, b: Mover) => number) => [...movers].sort(f).slice(0, 10)
    return {
      t: this.now,
      universe: symbols.length,
      indices: indices.map((s) => this.quote(s, mode)),
      breadth,
      sectors: [],
      gainers: by((a, b) => b.changePct - a.changePct),
      losers: by((a, b) => a.changePct - b.changePct),
      mostActive: by((a, b) => b.value - a.value),
    }
  }

  /** The session message: open with its close ahead, or closed until the next 09:15 IST. */
  session(mode: MarketMode, now: number): { phase: 'open' | 'closed'; nextChange: number } {
    if (mode === 'open') return { phase: 'open', nextChange: sessionStart('open', now) + SESSION_MINUTES * MINUTE }
    const istDay = Math.floor((now + IST) / DAY) * DAY - IST
    const opens = istDay + (9 * 60 + 15) * MINUTE
    return { phase: 'closed', nextChange: now < opens ? opens : opens + DAY }
  }
}
