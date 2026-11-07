import { createBrowserRouter, Navigate, useLocation } from 'react-router'
import { Agent } from './agent/Agent.tsx'
import { Home } from './home/Home.tsx'
import { Markets } from './markets/Markets.tsx'
import { Orders } from './orders/Orders.tsx'
import { Portfolio } from './portfolio/Portfolio.tsx'
import { AnalysisPage, analysisLoader } from './predictions/Analysis.tsx'
import { EdgeHistory } from './predictions/History.tsx'
import { Predictions, PredictionsError, predictionsLoader } from './predictions/Predictions.tsx'
import { Pricing } from './pricing/Pricing.tsx'
import { TrackRecord } from './record/TrackRecord.tsx'
import { YourPolarBear } from './you/YourPolarBear.tsx'
import { Research } from './research/Research.tsx'
import { Shell, ShellError, shellLoader } from './shell/Shell.tsx'
import { SignIn } from './signin/SignIn.tsx'
import { Strategies } from './strategies/Strategies.tsx'
import { SymbolPage } from './symbol/SymbolPage.tsx'
import { Terminal } from './terminal/Terminal.tsx'
import { TradeCheck } from './trades/TradeCheck.tsx'

/** The agents' page took a plain name; its old links, with their agent, session and view, still arrive. */
function ToLiveTrading() {
  const { search } = useLocation()
  return <Navigate to={`/live-trading${search}`} replace />
}

export const router = createBrowserRouter([
  { path: '/signin', Component: SignIn },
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
      { path: 'predictions', Component: Predictions, loader: predictionsLoader, ErrorBoundary: PredictionsError },
      { path: 'predictions/history', Component: EdgeHistory },
      { path: 'predictions/:symbol', Component: AnalysisPage, loader: analysisLoader, ErrorBoundary: PredictionsError },
      { path: 'track-record', Component: TrackRecord },
      // The models page became the Track record (design section 11); old links still arrive.
      { path: 'models', element: <Navigate to="/track-record" replace /> },
      { path: 'strategies', Component: Strategies },
      { path: 'research', Component: Research },
      { path: 'live-trading', Component: Agent },
      { path: 'agent', Component: ToLiveTrading },
      { path: 'trades', Component: TradeCheck },
      { path: 'pricing', Component: Pricing },
      { path: 'you', Component: YourPolarBear },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
