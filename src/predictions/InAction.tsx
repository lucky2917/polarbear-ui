// D-119: the Morning Edge's picks traded on paper for each amount. This page is the agents' journal and Mind, and the
// Morning Edge page shows each one's day in a panel.

import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { Agent, Agents, boardOf } from '../agent/Agent.tsx'
import { isSenior } from '../agent/describe.ts'
import { ProLock } from '../components/ProLock.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { fetchAgentAccounts, fetchAgents } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import styles from './InAction.module.css'

const BOARD_MS = 15_000
const TITLE = 'Predictions in action'
const LEDE =
  "Each amount below trades this morning's picks on paper: the buys and the short sales are placed at the open and closed at the end of the day, and every figure is after charges."

// The Senior Trader's slots trade their own book on their own page.
const morningEdge = (id: string) => !isSenior(id)

/** `/predictions/in-action`: the Morning Edge agents' journal and Mind. */
export function InAction() {
  return <Agent shows={morningEdge} />
}

function Lede() {
  return (
    <div className={styles.lede}>
      <p>{LEDE}</p>
      <Link to="/predictions/in-action" className={styles.more}>Open the agents' journal and Mind<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>
    </div>
  )
}

/** The Morning Edge page's panel: each amount's day so far, for whoever may watch the agents live (D-63). */
export function InActionPanel() {
  const list = useRequest('agents', fetchAgents)
  const watches = list.data !== undefined && (list.data.editable || list.data.public)
  const board = boardOf(useRequest(watches ? 'agent-accounts' : undefined, fetchAgentAccounts, BOARD_MS).data)
  if (list.data && watches) {
    return (
      <Agents title={TITLE} selected="" loaded={list.data.items} editable={false} board={board} shows={morningEdge}>
        <Lede />
      </Agents>
    )
  }
  return (
    <section aria-label={TITLE} className={styles.panel}>
      <h2 className={styles.title}>{TITLE}</h2>
      <Lede />
      {list.failed ? (
        <p className={styles.quiet}>Could not load the agents.</p>
      ) : list.data ? (
        <ProLock what="Watch each amount trade the picks live" detail="Every order with its reason, and each amount's day after charges, losses included." />
      ) : (
        <Skeleton rows={3} />
      )}
    </section>
  )
}
