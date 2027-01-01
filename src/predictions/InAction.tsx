// D-119: the Morning Edge's picks traded on paper for each amount. This page is the agents' journal and Mind, and the
// Morning Edge page lists each one's day in a tab.

import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Agent } from '../agent/Agent.tsx'
import { agentHref, isSenior } from '../agent/describe.ts'
import { ProLock } from '../components/ProLock.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { useNow } from '../data/live.ts'
import { fetchAgentAccounts, fetchAgents } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { paperBook } from '../overview/books.ts'
import { nextSort, shownBooks, type BookKey, type Sort } from '../overview/rows.ts'
import { AccountsTable } from '../overview/Workspace.tsx'
import styles from './InAction.module.css'

const BOARD_MS = 15_000
const TITLE = 'AI agents'
const LEDE =
  "Each amount trades this morning's picks on paper: the buys and the short sales are placed at the open and closed at the end of the day, and every figure is after charges."

// The AI Trader's slots trade their own book on their own page.
const morningEdge = (id: string) => !isSenior(id)

/** `/predictions/in-action`: the Morning Edge agents' journal and Mind. */
export function InAction() {
  return <Agent shows={morningEdge} />
}

/** The Morning Edge page's tab: each amount's day so far in one table, for whoever may watch the agents live (D-63). */
export function InActionPanel() {
  const navigate = useNavigate()
  const now = useNow()
  const [sort, setSort] = useState<Sort<BookKey>>({ key: 'capital', direction: 'desc' })
  const list = useRequest('agents', fetchAgents)
  const watches = list.data !== undefined && (list.data.editable || list.data.public)
  const result = useRequest(watches ? 'agent-accounts' : undefined, fetchAgentAccounts, BOARD_MS).data
  const accounts = result?.state === 'ready' ? result.accounts : undefined
  const books = list.data?.items.filter((a) => morningEdge(a.id)).map((a) => paperBook(a, accounts?.items.find((x) => x.agentId === a.id), accounts?.asOfT ?? now)) ?? []
  return (
    <section aria-label={TITLE} className={styles.panel}>
      <p className={styles.lede}>{LEDE}</p>
      {list.failed ? (
        <p className={styles.quiet}>Could not load the agents.</p>
      ) : !list.data ? (
        <Skeleton rows={3} />
      ) : !watches ? (
        <ProLock what="Watch each amount trade the picks live" detail="Every order with its reason, and each amount's day after charges, losses included." />
      ) : (
        <AccountsTable rows={shownBooks(books, '', sort)} chosen="" onChoose={(id) => navigate(agentHref(id))} sort={sort} onSort={(key) => setSort(nextSort(sort, key, ['name', 'kind', 'state']))} />
      )}
      <Link to="/predictions/in-action" className={styles.more}>Open the AI agents<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>
    </section>
  )
}
