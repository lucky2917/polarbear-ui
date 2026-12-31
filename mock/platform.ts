import type { ApiErrorBody, Billing, ChargesQuote, Checkout, CheckoutItem, CreditCosts, CreditItem, CreditPack, EmailPrefs, Feature, MeProfile, Memory, Plan, PublicPlans, UsageRules } from '../src/data/contract.ts'

// The engine's plans and charges as its platform contract serves them, mirroring the owner's config/plans.toml (D-63):
// one paid plan, nothing unlimited on any plan, questions paid by effort. Payments are closed until a provider is chosen.
const COSTS: CreditCosts = {
  ask: { min: 9, max: 16 }, askThinking: { min: 11, max: 22 }, draft: { min: 3, max: 3 }, draftThinking: { min: 6, max: 15 },
  backtest: 3, tradeCheck: 10, firstTradeCheckFree: true, firstQuestionDeep: true,
}
const USAGE: UsageRules = { bonusEvery: 200, bonusCredits: 20, bonusDays: 60, dailyCap: 300 }
const SIGNUP_CREDITS = 30
const MONTHLY_PRO = 1_000
const PERIOD_DAYS = 20
const PRO_FEATURES: Feature[] = ['deepThinking', 'fullPredictions', 'liveAlerts', 'liveAgents', 'fullTradeCheck']
const FREE_LIMITS = { watchlists: 1, symbolsPerList: 15 }
const PRO_LIMITS = { watchlists: 10, symbolsPerList: 50 }
const PLANS: Plan[] = [
  { id: 'free', name: 'Free', pricePaise: 0, interval: null, monthlyCredits: 0, signupCredits: SIGNUP_CREDITS, available: true, features: [], limits: FREE_LIMITS },
  { id: 'pro_monthly', name: 'Pro', pricePaise: 89_900, interval: 'month', monthlyCredits: MONTHLY_PRO, signupCredits: null, available: false, features: PRO_FEATURES, limits: PRO_LIMITS },
]
const SPEND_DETAIL = { ask: 'Research Desk question', draft: 'Strategy draft', backtest: 'Backtest', tradeCheck: 'Trade review' } as const
const PACKS: CreditPack[] = [
  { id: 'credits_60', name: '60 credits', pricePaise: 9_900, credits: 60 },
  { id: 'credits_250', name: '250 credits', pricePaise: 29_900, credits: 250 },
  { id: 'credits_600', name: '600 credits', pricePaise: 59_900, credits: 600 },
]
const HISTORY_PAGE = 20

// The engine's config/charges.toml in parts per billion of turnover; the mock prices like the engine so the
// calculator shows the engine's figures. The UI never holds these.
const RATES = {
  brokerageIntraday: 300_000,
  brokerageIntradayCapPaise: 2_000,
  brokerageDelivery: 0,
  sttIntradaySell: 250_000,
  sttDelivery: 1_000_000,
  exchange: 30_699,
  sebi: 1_000,
  stampIntradayBuy: 30_000,
  stampDeliveryBuy: 150_000,
  ipft: 1,
  gst: 180_000_000,
}
const MAX_PRICE_PAISE = 10_00_000_00
const MAX_QTY = 1_00_000

type Reply = { status: number; body?: unknown }
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } satisfies ApiErrorBody })

const part = (value: number, ppb: number) => Number((BigInt(value) * BigInt(ppb) + 500_000_000n) / 1_000_000_000n)

/** One fill's charges at the engine's rates, in paise; `exchange` includes IPFT. */
export function leg(side: 'buy' | 'sell', product: 'intraday' | 'delivery', value: number) {
  const intraday = product === 'intraday'
  const brokerage = intraday ? Math.min(part(value, RATES.brokerageIntraday), RATES.brokerageIntradayCapPaise) : part(value, RATES.brokerageDelivery)
  const stt = intraday ? (side === 'sell' ? part(value, RATES.sttIntradaySell) : 0) : part(value, RATES.sttDelivery)
  const stamp = side === 'buy' ? part(value, intraday ? RATES.stampIntradayBuy : RATES.stampDeliveryBuy) : 0
  const exchange = part(value, RATES.exchange)
  const sebi = part(value, RATES.sebi)
  const ipft = part(value, RATES.ipft)
  const gst = part(brokerage + exchange + sebi + ipft, RATES.gst)
  return { brokerage, stt, exchange: exchange + ipft, sebi, stamp, gst }
}

function wholeIn(text: string | null, min: number, max: number): number | undefined {
  if (text === null || !/^\d+$/.test(text)) return undefined
  const n = Number(text)
  return n >= min && n <= max ? n : undefined
}

/** `GET /v0/public/charges`: one round trip, bought and sold at the given prices. */
export function chargesQuote(params: URLSearchParams): Reply {
  const buy = wholeIn(params.get('buy'), 1, MAX_PRICE_PAISE)
  const sell = wholeIn(params.get('sell'), 1, MAX_PRICE_PAISE)
  const qty = wholeIn(params.get('qty'), 1, MAX_QTY)
  const product = params.get('product')
  if (buy === undefined || sell === undefined) return fail(400, 'bad_request', 'prices must be 1 paise to ₹10,00,000')
  if (qty === undefined) return fail(400, 'bad_request', 'quantity must be 1 to 1,00,000')
  if (product !== 'intraday' && product !== 'delivery') return fail(400, 'bad_request', 'product must be intraday or delivery')
  const buyValue = buy * qty
  const sellValue = sell * qty
  const a = leg('buy', product, buyValue)
  const b = leg('sell', product, sellValue)
  const lines: ChargesQuote['lines'] = [
    { id: 'brokerage', label: 'Brokerage', amount: a.brokerage + b.brokerage },
    { id: 'stt', label: 'Securities transaction tax', amount: a.stt + b.stt },
    { id: 'exchange', label: 'Exchange charges', amount: a.exchange + b.exchange },
    { id: 'sebi', label: 'SEBI fee', amount: a.sebi + b.sebi },
    { id: 'stamp', label: 'Stamp duty', amount: a.stamp + b.stamp },
    { id: 'gst', label: 'GST', amount: a.gst + b.gst },
  ]
  const charges = lines.reduce((sum, line) => sum + line.amount, 0)
  const gross = sellValue - buyValue
  const quote: ChargesQuote = { product, buyValue, sellValue, gross, lines, charges, net: gross - charges, breakevenPct: (charges / buyValue) * 100 }
  return { status: 200, body: quote }
}

export const publicPlans = (): PublicPlans => ({ plans: PLANS, packs: PACKS, costs: COSTS, usage: USAGE })

const ONBOARDED: MeProfile = { trades: 'both', experience: 'some', firstWant: 'research', onboarded: true }
const FRESH: MeProfile = { trades: null, experience: null, firstWant: null, onboarded: false }
const ALLOWED = {
  trades: ['intraday', 'delivery', 'both'],
  experience: ['new', 'some', 'experienced'],
  firstWant: ['trade_check', 'strategy', 'research', 'predictions'],
} as const

function readProfile(body: unknown): MeProfile | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const fields = body as Record<string, unknown>
  const keys = Object.keys(fields)
  if (keys.length !== 4 || !keys.every((k) => k in ALLOWED || k === 'onboarded')) return undefined
  if (typeof fields.onboarded !== 'boolean') return undefined
  for (const [key, allowed] of Object.entries(ALLOWED)) {
    const value = fields[key]
    if (value !== null && !(allowed as readonly unknown[]).includes(value)) return undefined
  }
  return fields as MeProfile
}

const DAY_MS = 86_400_000
const istDay = (t: number) => new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10)

/**
 * The day the balance runs out at the last 7 days' use, as the engine says it; Pro's grant ends with its period, so
 * what is left of it lasts at most that long. A whole account's grant stands in for the engine's buckets.
 */
function runsOutDay(history: CreditItem[], balance: number, pro: boolean, now: number): string | null {
  const used = -history.filter((i) => now - i.t < 7 * DAY_MS && (i.reason === 'spend' || i.reason === 'refund')).reduce((sum, i) => sum + i.delta, 0)
  if (used <= 0) return null
  const perDay = used / 7
  const grant = pro ? Math.min(balance, MONTHLY_PRO) : 0
  const days = Math.min(grant / perDay, PERIOD_DAYS) + (balance - grant) / perDay
  return istDay(now + Math.floor(days) * DAY_MS)
}

type Account = {
  profile: MeProfile
  history: CreditItem[]
  pro: boolean
  checkedTrades: boolean
  /** Contract section 9: each account's first Research Desk question thinks deeply on any plan. */
  deepTasteUsed: boolean
  /** Contract section 10: with an SMS provider the signup credits wait for a verified phone. */
  phone?: { number?: string; verified: boolean; tries?: number }
  /** What it remembers beyond the profile, as the engine keeps it (contract section 10). */
  memory: Pick<Memory, 'watchlist' | 'strategies' | 'questions' | 'tradeChecks'>
  /** Engine 6.11: product news is off until the person turns it on. */
  emailNews: boolean
  /** Payments: open only with the `payments=1` hook; a Pro renewal can be `halted`. */
  payments: { open: boolean; halted: boolean; cancelAtPeriodEnd: boolean; checkouts: Map<string, CheckoutItem> }
}

// Mock only: the signature every payment verification accepts, as the fake widget in the tests returns it.
export const MOCK_SIGNATURE = 'mock-signature'

/** Like the engine: exactly `{ news }`, a boolean. */
function readEmailPrefs(body: unknown): EmailPrefs | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const keys = Object.keys(body)
  const { news } = body as { news?: unknown }
  return keys.length === 1 && typeof news === 'boolean' ? { news } : undefined
}

function readCheckoutItem(body: unknown): CheckoutItem | undefined {
  const { plan, pack } = (body ?? {}) as { plan?: unknown; pack?: unknown }
  if (plan === 'pro_monthly') return { plan }
  if (typeof pack === 'string') return { pack }
  return undefined
}

// Mock only: the code every verification accepts, so tests and screens can claim the credits.
export const MOCK_CODE = '246810'
const PHONE = /^(?:\+91)?[6-9]\d{9}$/
// A number that has claimed its free credits before, as the engine refuses a second claim.
const CLAIMED = '9999999999'
// Mock only: what a Pro member who used PolarBear this week has spent, so the wallet can say how long the credits last.
function spentThisWeek(now: number): CreditItem[] {
  return [
    { t: now - 1 * DAY_MS, delta: -14, reason: 'spend', detail: SPEND_DETAIL.ask },
    { t: now - 2 * DAY_MS, delta: -3, reason: 'spend', detail: SPEND_DETAIL.backtest },
    { t: now - 3 * DAY_MS, delta: -11, reason: 'spend', detail: SPEND_DETAIL.ask },
  ]
}

// Mock only: an onboarded person's remembered history, an hour apart and newest first.
function rememberedHistory(now: number): Account['memory'] {
  const hoursAgo = (n: number) => now - n * 3_600_000
  return {
    watchlist: ['RELIANCE', 'HDFCBANK', 'ICICIBANK', 'INFY', 'TCS'],
    strategies: [{ t: hoursAgo(2), plain: 'Among the 200 most traded stocks, buy when the close is above its 200-day average and the 2-day RSI is below 10; hold up to 5 sessions.' }],
    questions: [
      { t: hoursAgo(1), question: 'How did RELIANCE do this year?', topic: 'RELIANCE this year' },
      { t: hoursAgo(3), question: 'Is TCS on today\'s Morning Edge lists?', topic: 'TCS and the Morning Edge' },
    ],
    tradeChecks: [{ t: hoursAgo(5), broker: 'Zerodha', from: '2026-10-01', to: '2026-10-30', roundTrips: 69, netPnl: -1_245_050, winRate: 0.42 }],
  }
}

export type SpendAction = 'ask' | 'draft' | 'backtest' | 'tradeCheck'
export type SignInOptions = { fresh?: boolean; credits?: number; pro?: boolean; sms?: boolean; payments?: boolean; halted?: boolean }

/** Each sign-in is its own person, like the disclaimer's acceptance, so parallel tests never share a wallet. */
export function createPlatform() {
  const accounts = new Map<string, Account>()

  function signIn(sessionId: string, { fresh = false, credits = SIGNUP_CREDITS, pro = false, sms = false, payments = false, halted = false }: SignInOptions = {}): void {
    // With an SMS provider, a new person's free credits wait for a verified phone; without one they come at signup.
    const waiting = sms && fresh
    const history: CreditItem[] = waiting ? [] : [{ t: Date.now(), delta: credits, reason: 'signup', detail: 'Signup credits' }]
    if (pro) history.unshift({ t: Date.now(), delta: MONTHLY_PRO, reason: 'subscription', detail: 'Pro, this month' })
    if (pro && !fresh) history.push(...spentThisWeek(Date.now()))
    accounts.set(sessionId, { profile: fresh ? FRESH : ONBOARDED, history, pro, checkedTrades: false, deepTasteUsed: false, phone: sms ? { verified: !waiting } : undefined, memory: fresh ? { watchlist: [], strategies: [], questions: [], tradeChecks: [] } : rememberedHistory(Date.now()),
      emailNews: false,
      payments: { open: payments, halted: pro && halted, cancelAtPeriodEnd: false, checkouts: new Map() },
    })
  }

  /** A fixed-price action's cost now: the first Trade review ever is free. Questions and drafts are paid by effort. */
  function fixedCost(account: Account, action: 'backtest' | 'tradeCheck'): number {
    if (action === 'tradeCheck' && !account.checkedTrades) return 0
    return COSTS[action]
  }

  const balanceOf = (account: Account) => account.history.reduce((sum, item) => sum + item.delta, 0)

  /**
   * Like the engine: a spending action is refused with 402 when the balance is short, and a Pro feature with 403 on a
   * free plan; `undefined` means it may go ahead. Credits are taken only when it answers (`spend`).
   */
  function admit(sessionId: string, action: SpendAction, thinking: unknown): { status: number; body: Record<string, unknown> } | undefined {
    const account = accounts.get(sessionId)
    if (!account) return undefined
    // A question may use the account's one taste of deep thinking (contract section 9).
    const tastes = action === 'ask' && !account.deepTasteUsed
    if (thinking === true && !account.pro && !tastes) {
      return { status: 403, body: { code: 'plan_required', message: 'Deep thinking is part of Pro.', feature: 'deepThinking' } }
    }
    // A question or draft starts on any balance and pauses when it runs out; it cannot start on none.
    const byEffort = action === 'ask' || action === 'draft'
    const cost = byEffort ? 1 : fixedCost(account, action)
    const balance = balanceOf(account)
    if (balance >= cost) return undefined
    const unit = (n: number) => `${n} credit${n === 1 ? '' : 's'}`
    const message = byEffort ? 'You are out of credits.' : `You need ${unit(cost)} for this; you have ${balance}.`
    return { status: 402, body: { code: 'payment_required', message, balance, cost } }
  }

  /** What this sign-in can spend now. */
  const balance = (sessionId: string) => {
    const account = accounts.get(sessionId)
    return account ? balanceOf(account) : 0
  }

  /** Takes credits: `spent` for a question or draft (never more than the balance), the fixed cost otherwise. */
  function spend(sessionId: string, action: SpendAction, spent?: number): void {
    const account = accounts.get(sessionId)
    if (!account) return
    const cost = action === 'ask' || action === 'draft' ? Math.min(spent ?? 0, balanceOf(account)) : fixedCost(account, action)
    if (action === 'tradeCheck') account.checkedTrades = true
    if (action === 'ask') account.deepTasteUsed = true
    if (cost > 0) account.history.unshift({ t: Date.now(), delta: -cost, reason: 'spend', detail: SPEND_DETAIL[action] })
  }

  /** Whether this sign-in's plan has a feature. */
  const has = (sessionId: string, feature: Feature) => (accounts.get(sessionId)?.pro ?? false) && PRO_FEATURES.includes(feature)

  /** Contract section 9: a free plan keeps one list of up to 15 symbols. */
  function checkWatchlists(sessionId: string, body: unknown): Reply | undefined {
    const limits = accounts.get(sessionId)?.pro ? PRO_LIMITS : FREE_LIMITS
    const lists = (body as { lists?: { symbols?: unknown[] }[] } | undefined)?.lists ?? []
    if (lists.length <= limits.watchlists && lists.every((l) => (l.symbols?.length ?? 0) <= limits.symbolsPerList)) return undefined
    return fail(400, 'bad_request', `Your plan holds ${limits.watchlists} watchlist${limits.watchlists === 1 ? '' : 's'} of up to ${limits.symbolsPerList} symbols; Pro holds ${PRO_LIMITS.watchlists} watchlists of up to ${PRO_LIMITS.symbolsPerList} symbols.`)
  }

  function billing(account: Account, cursor: string | null): Billing {
    const start = cursor === null ? 0 : Number(cursor)
    const items = account.history.slice(start, start + HISTORY_PAGE)
    const next = start + HISTORY_PAGE < account.history.length ? String(start + HISTORY_PAGE) : null
    const now = Date.now()
    const periodEndT = account.pro ? now + PERIOD_DAYS * DAY_MS : null
    return {
      plan: account.pro ? 'pro_monthly' : 'free',
      status: !account.pro ? 'none' : account.payments.halted ? 'halted' : 'active',
      periodEndT,
      cancelAtPeriodEnd: account.payments.cancelAtPeriodEnd,
      balance: balanceOf(account),
      monthlyGrant: account.pro ? MONTHLY_PRO : 0,
      features: account.pro ? PRO_FEATURES : [],
      limits: account.pro ? PRO_LIMITS : FREE_LIMITS,
      nextGrantAt: periodEndT !== null && !account.payments.cancelAtPeriodEnd ? istDay(periodEndT) : null,
      runsOutAt: runsOutDay(account.history, balanceOf(account), account.pro, now),
      costs: { ...COSTS, firstTradeCheckFree: !account.checkedTrades, firstQuestionDeep: !account.deepTasteUsed },
      usage: USAGE,
      plans: account.payments.open ? PLANS.map((p) => ({ ...p, available: true })) : PLANS,
      packs: PACKS,
      paymentsOpen: account.payments.open,
      history: { items, next },
      trialPending: account.phone !== undefined && !account.phone.verified,
    }
  }

  /** The reply for a signed-in platform route, or undefined when the route is not one of them. */
  function route(route: string, url: URL, body: unknown, sessionId: string): Reply | undefined {
    const account = accounts.get(sessionId)
    switch (route) {
      case 'GET /v0/billing':
        return account && { status: 200, body: billing(account, null) }
      case 'GET /v0/billing/history': {
        if (!account) return undefined
        const { items, next } = billing(account, url.searchParams.get('cursor')).history
        return { status: 200, body: { items, next } }
      }
      case 'GET /v0/me/profile':
        return account && { status: 200, body: account.profile }
      case 'PUT /v0/me/profile': {
        if (!account) return undefined
        const profile = readProfile(body)
        if (!profile) return fail(400, 'bad_request', 'profile fields must be trades, experience, firstWant and onboarded, each from its list')
        account.profile = profile
        return { status: 200, body: profile }
      }
      case 'POST /v0/me/phone': {
        if (!account) return undefined
        if (!account.phone) return fail(503, 'unavailable', 'Phone checks are not set up.')
        if (account.phone.verified) return fail(409, 'conflict', 'Your free credits are already yours.')
        // As the engine does: the number as typed, with +91, 91, 0, spaces or dashes.
        const number = String((body as { phone?: unknown } | undefined)?.phone ?? '').replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '')
        if (!PHONE.test(number)) return fail(400, 'bad_request', 'Enter a 10-digit Indian mobile number.')
        if (number === CLAIMED) return fail(409, 'conflict', 'This number has already had its free trial.')
        account.phone = { number, verified: false, tries: 5 }
        return { status: 202, body: { expiresInSeconds: 600, resendInSeconds: 60 } }
      }
      case 'POST /v0/me/phone/verify': {
        if (!account) return undefined
        if (!account.phone?.number) return fail(404, 'not_found', 'No code is waiting; ask for a new one.')
        if (account.phone.verified) return fail(409, 'conflict', 'Your free credits are already yours.')
        if ((body as { code?: unknown } | undefined)?.code !== MOCK_CODE) {
          account.phone.tries = (account.phone.tries ?? 5) - 1
          if (account.phone.tries <= 0) return fail(429, 'too_many_requests', 'Too many tries; ask for a new code in a minute.')
          return fail(400, 'bad_request', `That code is not right; ${account.phone.tries} tries left.`)
        }
        account.history.unshift({ t: Date.now(), delta: SIGNUP_CREDITS, reason: 'signup', detail: 'Signup credits' })
        account.phone.verified = true
        return { status: 200, body: { credits: SIGNUP_CREDITS, balance: balanceOf(account) } }
      }
      case 'GET /v0/me/memory': {
        if (!account) return undefined
        const { trades, experience, firstWant } = account.profile
        const memory: Memory = { profile: { trades, experience, firstWant }, ...account.memory }
        return { status: 200, body: memory }
      }
      case 'GET /v0/me/email-prefs':
        return account && { status: 200, body: { news: account.emailNews } satisfies EmailPrefs }
      case 'PUT /v0/me/email-prefs': {
        if (!account) return undefined
        const prefs = readEmailPrefs(body)
        if (!prefs) return fail(400, 'bad_request', 'email prefs must be { news } with news true or false')
        account.emailNews = prefs.news
        return { status: 200, body: prefs }
      }
      case 'POST /v0/billing/checkout': {
        if (!account) return undefined
        if (!account.payments.open) return fail(503, 'billing_unavailable', 'Payments open soon.')
        const item = readCheckoutItem(body)
        if (!item) return fail(400, 'bad_request', 'plan must be pro_monthly, or pack a pack id')
        if ('plan' in item && account.pro && !account.payments.halted) return fail(409, 'conflict', 'You already have Pro.')
        const priced = 'plan' in item ? PLANS.find((p) => p.id === item.plan) : PACKS.find((p) => p.id === item.pack)
        if (!priced) return fail(400, 'bad_request', 'No such plan or pack.')
        const checkoutId = `chk_${account.payments.checkouts.size + 1}`
        account.payments.checkouts.set(checkoutId, item)
        const checkout: Checkout = {
          checkoutId,
          kind: 'plan' in item ? 'subscription' : 'payment',
          keyId: 'rzp_test_mock',
          ...('plan' in item ? { subscriptionId: `sub_${checkoutId}` } : { orderId: `order_${checkoutId}` }),
          amount: priced.pricePaise,
          currency: 'INR',
          description: `PolarBear ${priced.name}`,
          prefill: { name: 'Demo User', email: 'demo@polarbear.local' },
          testMode: true,
        }
        return { status: 200, body: checkout }
      }
      case 'POST /v0/billing/verify': {
        if (!account) return undefined
        const { checkoutId, paymentId, signature } = (body ?? {}) as { checkoutId?: unknown; paymentId?: unknown; signature?: unknown }
        const item = account.payments.checkouts.get(String(checkoutId))
        if (!item) return fail(404, 'not_found', 'No such checkout.')
        if (typeof paymentId !== 'string' || signature !== MOCK_SIGNATURE) return fail(400, 'bad_request', 'The payment could not be confirmed.')
        account.payments.checkouts.delete(String(checkoutId))
        if ('plan' in item) {
          account.pro = true
          account.payments.halted = false
          account.payments.cancelAtPeriodEnd = false
          account.history.unshift({ t: Date.now(), delta: MONTHLY_PRO, reason: 'subscription', detail: 'Pro, this month' })
        } else {
          const pack = PACKS.find((p) => p.id === item.pack)!
          account.history.unshift({ t: Date.now(), delta: pack.credits, reason: 'purchase', detail: pack.name })
        }
        return { status: 200, body: billing(account, null) }
      }
      case 'POST /v0/billing/cancel':
        if (!account) return undefined
        if (!account.pro || account.payments.cancelAtPeriodEnd) return fail(409, 'conflict', 'You have no plan to cancel.')
        account.payments.cancelAtPeriodEnd = true
        return { status: 200, body: billing(account, null) }
      case 'DELETE /v0/me/memory':
        if (!account) return undefined
        account.memory = { ...account.memory, strategies: [], questions: [], tradeChecks: [] }
        return { status: 204 }
      default:
        return undefined
    }
  }

  return { signIn, admit, spend, balance, has, checkWatchlists, route, forget: (sessionId: string) => accounts.delete(sessionId) }
}
