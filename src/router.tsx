import { createBrowserRouter, Navigate, useLocation } from 'react-router'
import { Home } from './home/Home.tsx'
import { Markets } from './markets/Markets.tsx'
import { Orders } from './orders/Orders.tsx'
import { Portfolio } from './portfolio/Portfolio.tsx'
import { Pricing } from './pricing/Pricing.tsx'
import { YourPolarBear } from './you/YourPolarBear.tsx'
import { Research } from './research/Research.tsx'
import { Senior } from './senior/Senior.tsx'
import { Shell, ShellError, shellLoader } from './shell/Shell.tsx'
import { SignIn } from './signin/SignIn.tsx'
import { Strategies } from './strategies/Strategies.tsx'
import { SymbolPage } from './symbol/SymbolPage.tsx'
import { Terminal } from './terminal/Terminal.tsx'
import { TradeCheck } from './trades/TradeCheck.tsx'

// A link to one agent or to the Mind is a link to the Morning Edge agents' page, which moved under Morning Edge.
const toAgents = (search: string) => {
  const query = new URLSearchParams(search)
  return query.has('agent') || query.has('view')
}

/** The agents' page took a plain name; its old links, with their agent, session and view, still arrive. */
function ToLiveTrading() {
  const { search } = useLocation()
  return <Navigate to={`${toAgents(search) ? '/predictions/in-action' : '/live-trading'}${search}`} replace />
}

/** The AI Trader's page, which keeps this address; the agents' old links on it go on to their page. */
function LiveTrading() {
  const { search } = useLocation()
  return toAgents(search) ? <Navigate to={`/predictions/in-action${search}`} replace /> : <Senior />
}

// The policies are public and read rarely, so they load on their own, signed in or out.
const legal = () => import('./legal/Legal.tsx')
const guides = () => import('./guides/Guides.tsx')
const NoFallback = () => null

// The data pages are large and a visit opens one or two, so each loads when it is opened (UI-SPEC P-1).
const edge = async () => {
  const page = await import('./predictions/Predictions.tsx')
  return { Component: page.Predictions, loader: page.predictionsLoader, ErrorBoundary: page.PredictionsError }
}
const analysis = async () => {
  const [page, { PredictionsError }] = await Promise.all([import('./predictions/Analysis.tsx'), import('./predictions/Predictions.tsx')])
  return { Component: page.AnalysisPage, loader: page.analysisLoader, ErrorBoundary: PredictionsError }
}

export const router = createBrowserRouter([
  { path: '/signin', Component: SignIn },
  { path: '/terms', lazy: async () => ({ Component: (await legal()).Terms }), HydrateFallback: NoFallback },
  { path: '/privacy', lazy: async () => ({ Component: (await legal()).Privacy }), HydrateFallback: NoFallback },
  { path: '/refunds', lazy: async () => ({ Component: (await legal()).Refunds }), HydrateFallback: NoFallback },
  { path: '/contact', lazy: async () => ({ Component: (await legal()).Contact }), HydrateFallback: NoFallback },
  { path: '/brokerage-calculator', lazy: async () => ({ Component: (await guides()).BrokerageCalculator }), HydrateFallback: NoFallback },
  { path: '/paper-trading', lazy: async () => ({ Component: (await guides()).PaperTrading }), HydrateFallback: NoFallback },
  { path: '/tradebook-analyzer', lazy: async () => ({ Component: (await guides()).TradebookAnalyzer }), HydrateFallback: NoFallback },
  { path: '/backtesting', lazy: async () => ({ Component: (await guides()).Backtesting }), HydrateFallback: NoFallback },
  {
    path: '/',
    Component: Shell,
    loader: shellLoader,
    ErrorBoundary: ShellError,
    HydrateFallback: () => null,
    children: [
      { index: true, Component: Home },
      { path: 'cockpit', Component: Terminal },
      { path: 'markets', Component: Markets },
      { path: 'symbol/:symbol', Component: SymbolPage },
      { path: 'orders', Component: Orders },
      { path: 'portfolio', Component: Portfolio },
      { path: 'predictions', lazy: edge, HydrateFallback: NoFallback },
      { path: 'predictions/history', lazy: async () => ({ Component: (await import('./predictions/History.tsx')).EdgeHistory }), HydrateFallback: NoFallback },
      { path: 'predictions/in-action', lazy: async () => ({ Component: (await import('./predictions/InAction.tsx')).InAction }), HydrateFallback: NoFallback },
      { path: 'predictions/:symbol', lazy: analysis, HydrateFallback: NoFallback },
      { path: 'track-record', lazy: async () => ({ Component: (await import('./record/TrackRecord.tsx')).TrackRecord }), HydrateFallback: NoFallback },
      // The models page became the Track record (design section 11); old links still arrive.
      { path: 'models', element: <Navigate to="/track-record" replace /> },
      { path: 'strategies', Component: Strategies },
      { path: 'research', Component: Research },
      { path: 'live-trading', Component: LiveTrading },
      { path: 'agent', Component: ToLiveTrading },
      { path: 'trades', Component: TradeCheck },
      { path: 'pricing', Component: Pricing },
      { path: 'you', Component: YourPolarBear },
      // The owner's pages are for a few accounts and the desk draws its own chart, so they load only when opened.
      { path: 'analytics', lazy: async () => ({ Component: (await import('./analytics/Analytics.tsx')).Analytics }), HydrateFallback: NoFallback },
      { path: 'desk', lazy: async () => ({ Component: (await import('./desk/Desk.tsx')).Desk }), HydrateFallback: NoFallback },
      { path: 'fyers', lazy: async () => ({ Component: (await import('./fyers/Fyers.tsx')).Fyers }), HydrateFallback: NoFallback },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
