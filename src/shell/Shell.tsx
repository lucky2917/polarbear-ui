import { Outlet, redirect, useLoaderData, useRevalidator } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { Toasts } from '../components/Toast.tsx'
import { ApiError, request } from '../data/api.ts'
import type { Me } from '../data/contract.ts'
import { useTopics } from '../data/live.ts'
import { CommandPalette } from './CommandPalette.tsx'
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

export function Shell() {
  const me = useLoaderData<typeof shellLoader>()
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
