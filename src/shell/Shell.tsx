import { lazy, Suspense, useEffect, useState } from 'react'
import { Outlet, redirect, useLoaderData, useLocation, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { Toasts } from '../components/Toast.tsx'
import { loadAccounts } from '../data/accounts.ts'
import { ApiError, request } from '../data/api.ts'
import type { Me } from '../data/contract.ts'
import { session, useIstDay, useNow, useTopics, useValue } from '../data/live.ts'
import { sessionTone } from '../data/clock.ts'
import { fetchProfile, refreshBilling } from '../data/platform.ts'
import { fetchDisclaimer } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { PolicyLinks } from '../legal/SiteFooter.tsx'
import { Onboarding } from '../onboarding/Onboarding.tsx'
import { CommandPalette } from './CommandPalette.tsx'
import { DisclaimerBoard } from './Disclaimer.tsx'
import { mode } from './mode.ts'
import { Pulse } from './Pulse.tsx'
import { NavRail } from './NavRail.tsx'
import { ShortcutHelp, useGlobalShortcuts } from './shortcuts.tsx'
import { TopBar } from './TopBar.tsx'
import { firstRun, startTour, Tour } from './Tour.tsx'
import { Wallet } from '../billing/Wallet.tsx'
import styles from './Shell.module.css'

const Landing = lazy(() => import('../landing/Landing.tsx'))

// Every page shows the selected account's trading and the TopBar's indicators.
const GLOBAL_TOPICS = ['accounts', 'orders', 'positions', 'holdings', 'feeds', 'session', 'indices']

/** The signed-in person, or null for a visitor on `/`, who sees the landing page (D-42). */
export async function shellLoader({ request: req }: LoaderFunctionArgs): Promise<Me | null> {
  const home = new URL(req.url).pathname === '/'
  // Every sign-in sets the readable csrf cookie, so without it the visitor is signed out and asking would only log a 401.
  if (home && !document.cookie.includes('pb_csrf=')) return null
  try {
    return await request<Me>('GET', '/v0/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      if (home) return null
      throw redirect('/signin')
    }
    throw error
  }
}

export function Shell() {
  const me = useLoaderData<typeof shellLoader>()
  if (!me) {
    return (
      <Suspense fallback={null}>
        <Landing />
      </Suspense>
    )
  }
  return <Onboarded me={me} />
}

/**
 * UI-SPEC 7.17: onboarding comes first, only while the profile says it is not done (D-43). It is not a safety
 * gate, so a profile that cannot be read lets the person straight through to the board.
 */
function Onboarded({ me }: { me: Me }) {
  const profile = useRequest('profile', fetchProfile)
  const navigate = useNavigate()
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    void refreshBilling()
  }, [])

  if (!profile.data && !profile.failed) return null
  if (profile.data && !profile.data.onboarded && !finished) {
    return (
      <Onboarding
        onDone={(path) => {
          setFinished(true)
          navigate(path)
        }}
      />
    )
  }
  return <Board me={me} tour={finished} />
}

/**
 * UI-SPEC 7.15: nothing of the app is rendered until today's disclaimer is accepted, so no page, stream or
 * shortcut runs behind the board. It is asked for again when the IST day turns, so a tab left open overnight
 * shows the board before it is used the next day.
 */
function Board({ me, tour }: { me: Me; tour: boolean }) {
  const today = useIstDay()
  const disclaimer = useRequest(`disclaimer|${today}`, fetchDisclaimer)
  const [acceptedOn, setAcceptedOn] = useState<number>()
  const [changed, setChanged] = useState(false)

  if (disclaimer.failed) {
    return (
      <div className={styles.error}>
        <ErrorState message="Could not load today's disclaimer." onRetry={disclaimer.retry} />
      </div>
    )
  }
  if (!disclaimer.data) return null
  if (disclaimer.data.acceptedToday || acceptedOn === today) return <SignedIn me={me} footer={disclaimer.data.footer} tour={tour} />
  return (
    <DisclaimerBoard
      disclaimer={disclaimer.data}
      changed={changed}
      onAccepted={() => {
        setAcceptedOn(today)
        setChanged(false)
      }}
      onChanged={() => {
        setChanged(true)
        disclaimer.retry()
      }}
    />
  )
}

/**
 * D-98: the accent follows the engine's session phase, set on the root so menus and sheets in the top layer follow it
 * too. A component of its own, so the one-second clock re-renders nothing else.
 */
function SessionTone() {
  const phase = useValue(session)
  const now = useNow()
  const tone = phase ? sessionTone(phase.phase, phase.nextChange, now) : undefined
  useEffect(() => {
    const root = document.documentElement
    if (tone) root.dataset.session = tone
    return () => {
      delete root.dataset.session
    }
  }, [tone])
  return null
}

function SignedIn({ me, footer, tour }: { me: Me; footer: string; tour: boolean }) {
  const { pathname } = useLocation()
  const layout = useValue(mode)
  useTopics(GLOBAL_TOPICS)
  useGlobalShortcuts()
  useEffect(() => {
    // A failed read changes nothing on screen: the stream still carries every account the engine already holds.
    loadAccounts().catch(() => undefined)
  }, [])
  useEffect(() => {
    if (!tour) return
    firstRun.set(true)
    startTour('shell', { once: true })
  }, [tour])
  return (
    <div className={styles.shell} data-mode={layout}>
      <SessionTone />
      <TopBar name={me.name} />
      <div className={styles.pulse}>
        <Pulse />
      </div>
      <NavRail />
      <main className={styles.page}>
        <div key={pathname} className={styles.route}>
          <Outlet />
        </div>
      </main>
      <footer className={styles.footer}>
        <p>{footer}</p>
        <PolicyLinks label="Legal" className={styles.policies} />
      </footer>
      <CommandPalette />
      <ShortcutHelp />
      <Tour />
      <Wallet />
      <Toasts />
    </div>
  )
}

export function ShellError() {
  const { revalidate } = useRevalidator()
  return (
    <div className={styles.error}>
      <ErrorState message="Could not load your session." onRetry={() => void revalidate()} />
    </div>
  )
}
