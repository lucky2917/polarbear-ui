import { useState } from 'react'
import { Outlet, redirect, useLoaderData, useRevalidator } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { Toasts } from '../components/Toast.tsx'
import { ApiError, request } from '../data/api.ts'
import type { Me } from '../data/contract.ts'
import { useIstDay, useTopics } from '../data/live.ts'
import { fetchDisclaimer } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { CommandPalette } from './CommandPalette.tsx'
import { DisclaimerBoard } from './Disclaimer.tsx'
import { IndexStrip } from './Indicators.tsx'
import { NavRail } from './NavRail.tsx'
import { ShortcutHelp, useGlobalShortcuts } from './shortcuts.tsx'
import { StatusBar } from './StatusBar.tsx'
import { TopBar } from './TopBar.tsx'
import styles from './Shell.module.css'

// Every page shows the selected account's trading and the TopBar's indicators.
const GLOBAL_TOPICS = ['accounts', 'orders', 'positions', 'holdings', 'feeds', 'session', 'indices']

export async function shellLoader(): Promise<Me> {
  try {
    return await request<Me>('GET', '/v0/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw redirect('/signin')
    throw error
  }
}

/**
 * UI-SPEC 7.15: nothing of the app is rendered until today's disclaimer is accepted, so no page, stream or
 * shortcut runs behind the board. It is asked for again when the IST day turns, so a tab left open overnight
 * shows the board before it is used the next day.
 */
export function Shell() {
  const me = useLoaderData<typeof shellLoader>()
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
  if (disclaimer.data.acceptedToday || acceptedOn === today) return <SignedIn me={me} footer={disclaimer.data.footer} />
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

function SignedIn({ me, footer }: { me: Me; footer: string }) {
  useTopics(GLOBAL_TOPICS)
  useGlobalShortcuts()
  return (
    <div className={styles.shell}>
      <TopBar name={me.name} />
      <div className={styles.mobileStrip}>
        <IndexStrip />
      </div>
      <NavRail />
      <main className={styles.page}>
        <Outlet />
      </main>
      <p className={styles.footer}>{footer}</p>
      <StatusBar version={me.engineVersion} />
      <CommandPalette />
      <ShortcutHelp />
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
