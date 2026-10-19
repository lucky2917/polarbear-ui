import { createBrowserRouter, Navigate } from 'react-router'
import { Shell, ShellError, shellLoader } from './shell/Shell.tsx'
import { SignIn } from './signin/SignIn.tsx'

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
      { index: true, element: null },
      { path: 'markets', element: null },
      { path: 'symbol/:symbol', element: null },
      { path: 'orders', element: null },
      { path: 'portfolio', element: null },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
