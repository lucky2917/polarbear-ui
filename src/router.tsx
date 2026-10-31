import { createBrowserRouter, Navigate } from 'react-router'
import { Markets } from './markets/Markets.tsx'
import { AnalysisPage, analysisLoader } from './predictions/Analysis.tsx'
import { Predictions, PredictionsError, predictionsLoader } from './predictions/Predictions.tsx'
import { Shell, ShellError, shellLoader } from './shell/Shell.tsx'
import { SignIn } from './signin/SignIn.tsx'
import { SymbolPage } from './symbol/SymbolPage.tsx'
import { Terminal } from './terminal/Terminal.tsx'

// Page bodies arrive with their milestones (UI-SPEC section 14); until then each
// route renders the shell alone.
export const router = createBrowserRouter([
  { path: '/signin', Component: SignIn },
  {
    path: '/',
    Component: Shell,
    loader: shellLoader,
    ErrorBoundary: ShellError,
    HydrateFallback: () => null,
    children: [
      { index: true, Component: Terminal },
      { path: 'markets', Component: Markets },
      { path: 'symbol/:symbol', Component: SymbolPage },
      { path: 'orders', element: null },
      { path: 'portfolio', element: null },
      { path: 'predictions', Component: Predictions, loader: predictionsLoader, ErrorBoundary: PredictionsError },
      { path: 'predictions/:symbol', Component: AnalysisPage, loader: analysisLoader, ErrorBoundary: PredictionsError },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
