import { Outlet, redirect, useLoaderData, useRevalidator } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { ApiError, request } from '../data/api.ts'
import type { Me } from '../data/contract.ts'
import { NavRail } from './NavRail.tsx'
import { TopBar } from './TopBar.tsx'
import styles from './Shell.module.css'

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
  return (
    <div className={styles.shell}>
      <TopBar name={me.name} />
      <NavRail />
      <main className={styles.page}>
        <Outlet />
      </main>
      <footer className={styles.status} />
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
