// The AI Trader's portfolios as cards, each with its live day (UI-SPEC 7.24).

import { Link } from 'react-router'
import type { AgentAccount, AgentConfig } from '../data/contract.ts'
import { formatMoney, formatMoneyChange, formatPercent, formatQty, MISSING } from '../format.ts'
import { show, sign } from '../overview/parts.tsx'
import { Sparkline, useSamples, type Board } from './board.tsx'
import { agentHref, agentName, liveState, wholeRupees } from './describe.ts'
import styles from './AgentCards.module.css'

function Today({ agentId, live, state }: { agentId: string; live?: AgentAccount; state?: string }) {
  return (
    <span className={styles.today}>
      <span className={styles.todayPnl} data-sign={sign(live?.dayPnl)}>
        {show(live?.dayPnl, formatMoneyChange)}
        {live && <span>{formatPercent((live.dayPnl / live.capital) * 100)}</span>}
      </span>
      <Sparkline agentId={agentId} />
      <span className={styles.todayFacts}>
        <span>Charges {show(live?.chargesToday, formatMoney)}</span>
        <span>Open {show(live?.openPositions, formatQty)}</span>
        <span>Filled {live ? `${formatQty(live.ordersFilled)} of ${formatQty(live.ordersPlaced)}` : MISSING}</span>
      </span>
      {state !== undefined && <span className={styles.todayState}>{state}</span>}
    </span>
  )
}

export function AgentCards({ title, agents, board }: { title: string; agents: AgentConfig[]; board: Board }) {
  useSamples(board)
  return (
    <section className={styles.panel} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      {board.note !== undefined && <p className={styles.note}>{board.note}</p>}
      <ul className={styles.cards}>
        {agents.map((agent) => {
          const live = board.items?.find((a) => a.agentId === agent.id)
          return (
            <li key={agent.id} className={styles.card}>
              <Link to={agentHref(agent.id)} className={styles.cardLink}>
                <span className={styles.cardName}>{agentName(agent.name)}</span>
                <span className={styles.cardCapital}>{wholeRupees(agent.capital)}</span>
                <Today agentId={agent.id} live={live} state={liveState(live, undefined, board.asOfT ?? 0)} />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
