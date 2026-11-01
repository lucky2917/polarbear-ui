// Paper trading over REST (UI-SPEC 10.5). Live changes to orders, positions, holdings and
// accounts arrive on the stream (live.ts); these calls place, change and page through them.

import type {
  Account,
  AgentAccounts,
  AgentConfig,
  AgentConfigs,
  AgentDay,
  AgentDaySummary,
  AgentList,
  AskAnswer,
  AskRequest,
  Disclaimer,
  DisclaimerAccept,
  DisclaimerAccepted,
  Layout,
  Markets,
  NewAccount,
  NewsItem,
  Order,
  OrderDetail,
  OrderModify,
  OrderPreview,
  OrderRequest,
  Page,
  Pipeline,
  Portfolio,
  PortfolioRange,
  Position,
  PositionModify,
  Profile,
  Stats,
  StrategyCheck,
  StrategyDraftRequest,
  StrategyLibrary,
  StrategyReport,
  StrategyRequest,
  Trade,
  TradeCheckRequest,
  TradeReport,
} from './contract.ts'
import { ApiError, request } from './api.ts'

type Query = Record<string, string | number | undefined>

function withQuery(path: string, query: Query): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value))
  const text = params.toString()
  return text ? `${path}?${text}` : path
}

export const fetchAccounts = () => request<Page<Account>>('GET', '/v0/accounts')
export const fetchProfiles = () => request<Page<Profile>>('GET', '/v0/profiles')
export const openAccount = (body: NewAccount) => request<Account>('POST', '/v0/accounts', body)
export const resetAccount = (id: string) => request<Account>('POST', `/v0/accounts/${id}/reset`)

export const previewOrder = (body: OrderRequest) => request<OrderPreview>('POST', '/v0/orders/preview', body)
export const placeOrder = (body: OrderRequest) => request<Order>('POST', '/v0/orders', body)
export const modifyOrder = (id: string, body: OrderModify) => request<Order>('PATCH', `/v0/orders/${id}`, body)
export const cancelOrder = (id: string) => request<Order>('DELETE', `/v0/orders/${id}`)
export const fetchOrder = (id: string) => request<OrderDetail>('GET', `/v0/orders/${id}`)

export const setExits = (accountId: string, symbol: string, body: PositionModify) =>
  request<Position>('PATCH', `/v0/accounts/${accountId}/positions/${encodeURIComponent(symbol)}`, body)

export type OrdersQuery = { account: string; from?: number; to?: number; status?: string; symbol?: string; side?: string; cursor?: string }
export const fetchOrders = (query: OrdersQuery) => request<Page<Order>>('GET', withQuery('/v0/orders', query))

export type TradesQuery = { account: string; from?: number; to?: number; symbol?: string; cursor?: string }
export const fetchTrades = (query: TradesQuery) => request<Page<Trade>>('GET', withQuery('/v0/trades', query))

export const fetchPortfolio = (account: string, range: PortfolioRange) =>
  request<Portfolio>('GET', withQuery('/v0/portfolio', { account, range }))

export const fetchMarkets = () => request<Markets>('GET', '/v0/markets')
export const fetchStats = (symbol: string) => request<Stats>('GET', `/v0/stats/${encodeURIComponent(symbol)}`)
export const fetchNews = (symbol: string, cursor?: string) => request<Page<NewsItem>>('GET', withQuery('/v0/news', { symbol, cursor }))
export const fetchPipeline = () => request<Pipeline>('GET', '/v0/pipeline')

export const fetchLayout = (symbol: string) => request<Layout>('GET', `/v0/layouts/${encodeURIComponent(symbol)}`)
export const saveLayout = (symbol: string, layout: Layout) => request<Layout>('PUT', `/v0/layouts/${encodeURIComponent(symbol)}`, layout)

export const checkStrategy = (body: StrategyRequest) => request<StrategyCheck>('POST', '/v0/strategies/check', body)
export const backtestStrategy = (body: StrategyRequest) => request<StrategyReport>('POST', '/v0/strategies/backtest', body)
export const draftStrategy = (body: StrategyDraftRequest) => request<StrategyCheck>('POST', '/v0/strategies/draft', body)
export const fetchStrategyLibrary = () => request<StrategyLibrary>('GET', '/v0/strategies/library')

export const askQuestion = (body: AskRequest) => request<AskAnswer>('POST', '/v0/ask', body)

export const MAIN_AGENT = 'main'
// The main agent's journal is the original one, asked for without an agent as before.
const agentQuery = (agent: string) => ({ agent: agent === MAIN_AGENT ? undefined : agent })

export const fetchAgents = () => request<AgentList>('GET', '/v0/agent/agents')
export const saveAgents = (items: AgentConfig[]) => request<AgentConfigs>('PUT', '/v0/agent/agents', { items })
export const fetchAgentDays = (agent: string) => request<Page<AgentDaySummary>>('GET', withQuery('/v0/agent/days', agentQuery(agent)))
export const fetchAgentDay = (agent: string, session: string) =>
  request<AgentDay>('GET', withQuery(`/v0/agent/days/${encodeURIComponent(session)}`, agentQuery(agent)))

/** `missing`: the engine has no such route yet. Never rejects, so a refresh keeps running through a failed answer. */
export type AgentAccountsResult = { state: 'ready'; accounts: AgentAccounts } | { state: 'missing' } | { state: 'failed' }

export async function fetchAgentAccounts(): Promise<AgentAccountsResult> {
  try {
    return { state: 'ready', accounts: await request<AgentAccounts>('GET', '/v0/agent/accounts') }
  } catch (error) {
    return error instanceof ApiError && error.status === 404 ? { state: 'missing' } : { state: 'failed' }
  }
}

export const fetchDisclaimer = () => request<Disclaimer>('GET', '/v0/disclaimer')
export const acceptDisclaimer = (body: DisclaimerAccept) => request<DisclaimerAccepted>('POST', '/v0/disclaimer/accept', body)

export const analyseTrades = (body: TradeCheckRequest) => request<TradeReport>('POST', '/v0/trades/analyse', body)
