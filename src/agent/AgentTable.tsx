// Every agent in one table, and the menu its owner changes the list from (UI-SPEC 7.13, D-130).

import { SlidersHorizontal, X } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Popover } from '../components/Popover.tsx'
import screen from '../components/Screen.module.css'
import table from '../components/Table.module.css'
import type { AgentConfig } from '../data/contract.ts'
import { fetchAgentDay, fetchAgentDays, MAIN_AGENT } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoneyChange, formatPercent, formatQty, MISSING } from '../format.ts'
import { paperBook } from '../overview/books.ts'
import { placeUnder, show, sign, SortHead } from '../overview/parts.tsx'
import { nextSort, shownBooks, type BookKey, type Sort } from '../overview/rows.ts'
import forms from '../trading/forms.module.css'
import { Sparkline, type Board } from './board.tsx'
import { agentHref, agentName, agentStatus, groupDigits, liveState, newAgent, wholeRupees } from './describe.ts'
import styles from './AgentTable.module.css'

const MENU = 'manage-agents'
// The journal changes twice a day, at the morning orders and after the close, and the engine reads it from files.
export const JOURNAL_MS = 60_000

type RowProps = { agent: AgentConfig; selected: boolean; board: Board; today?: string }

function AgentRow({ agent, selected, board, today }: RowProps) {
  const navigate = useNavigate()
  const days = useRequest(today && `agent-days|${agent.id}`, () => fetchAgentDays(agent.id), JOURNAL_MS)
  const latest = days.data?.items[0]
  // Asked for only once the journal lists today, so a day core has not written yet is never a failed request.
  const journal = useRequest(today && latest?.session === today ? `agent-today|${agent.id}|${today}` : undefined, () => fetchAgentDay(agent.id, today ?? ''), JOURNAL_MS)
  const live = board.items?.find((a) => a.agentId === agent.id)
  return (
    <tr aria-selected={selected} onClick={() => navigate(agentHref(agent.id))}>
      <td>
        <Link to={agentHref(agent.id)} className={screen.pick} aria-current={selected ? 'true' : undefined} onClick={(e) => e.stopPropagation()}>{agentName(agent.name)}</Link>
        <small>{liveState(live, journal.data, board.asOfT ?? 0) ?? '\u00a0'}</small>
      </td>
      <td className={table.num} data-hide="phone">{wholeRupees(agent.capital)}</td>
      <td data-hide="small"><Sparkline agentId={agent.id} /></td>
      <td className={table.num}>
        <span data-sign={sign(live?.dayPnl)} className={styles.result}>{show(live?.dayPnl, formatMoneyChange)}</span>
        <small data-sign={sign(live?.dayPnl)}>{live ? formatPercent((live.dayPnl / live.capital) * 100) : MISSING}</small>
      </td>
      <td className={table.num} data-hide="phone">
        {live ? `${formatQty(live.ordersFilled)} of ${formatQty(live.ordersPlaced)}` : MISSING}
        <small>{show(live?.openPositions, formatQty)} open</small>
      </td>
      {today && (
        <td className={table.num}>
          <span data-sign={sign(latest?.dayPnl)}>{show(latest?.dayPnl, formatMoneyChange)}</span>
          <small>{days.failed ? 'Journal not loaded' : days.data ? agentStatus(latest) : '\u00a0'}</small>
        </td>
      )}
    </tr>
  )
}

type Props = {
  label?: string
  agents: AgentConfig[]
  selected?: string
  board: Board
  /** The day whose journal is read; left out for agents that keep none. */
  today?: string
}

export function AgentTable({ label = 'Agents', agents, selected, board, today }: Props) {
  const [sort, setSort] = useState<Sort<BookKey>>({ key: 'capital', direction: 'desc' })
  const head = { sort, onSort: (key: BookKey) => setSort(nextSort(sort, key, ['name'])) }
  const books = shownBooks(agents.map((a) => paperBook(a, board.items?.find((x) => x.agentId === a.id), board.asOfT ?? 0)), '', sort)
  return (
    <section className={`${screen.panel} ${styles.panel}`} aria-label={label}>
      {board.note !== undefined && <p className={styles.note}>{board.note}</p>}
      <div className={`${screen.body} ${styles.body}`}>
        <table className={`${table.table} ${screen.table} ${styles.table}`} aria-label={label}>
          <thead>
            <tr>
              <SortHead column="name" {...head}>Agent</SortHead>
              <SortHead column="capital" num hide="phone" {...head}>Own money</SortHead>
              <th scope="col" data-hide="small">Trend</th>
              <SortHead column="pnl" num {...head}>Today</SortHead>
              <th scope="col" className={table.num} data-hide="phone">Filled</th>
              {today && <th scope="col" className={table.num}>Last session</th>}
            </tr>
          </thead>
          <tbody>
            {books.map((b) => {
              const agent = agents.find((a) => a.id === b.id)
              return agent && <AgentRow key={b.id} agent={agent} selected={b.id === selected} board={board} today={today} />
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

type ManageProps = {
  /** The whole list, as a change sends it whole. */
  all: AgentConfig[]
  shown: AgentConfig[]
  saving: boolean
  problem?: string
  onSave: (agents: AgentConfig[]) => Promise<boolean>
  onRemoved: (id: string) => void
}

/** The owner adds an agent at a budget or removes one; the main agent always stays. */
export function ManageAgents({ all, shown, saving, problem, onSave, onRemoved }: ManageProps) {
  const errorId = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const made = newAgent(text, all)
    if ('error' in made) return setError(made.error)
    if (await onSave([...all, made.agent])) setText('')
  }

  async function remove(id: string) {
    if (await onSave(all.filter((a) => a.id !== id))) onRemoved(id)
  }

  const shownError = error ?? problem
  return (
    <>
      <Button variant="secondary" popoverTarget={MENU} onClick={(e) => placeUnder(e, MENU, 'end')}>
        <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />Manage agents
      </Button>
      <Popover id={MENU} label="Manage agents" className={styles.menu}>
        <form aria-label="Add an agent" onSubmit={submit}>
          <h2>Add an agent</h2>
          <div className={styles.add}>
            <label className={styles.budget} data-invalid={error !== undefined || undefined}>
              <span aria-hidden="true">₹</span>
              <input
                aria-label="New agent's budget in rupees"
                inputMode="numeric"
                placeholder="5,000 to 1 crore"
                value={text}
                aria-invalid={error !== undefined}
                aria-describedby={error === undefined ? undefined : errorId}
                onChange={(e) => {
                  setText(groupDigits(e.target.value))
                  setError(undefined)
                }}
              />
            </label>
            <Button type="submit" variant="primary" disabled={saving || text === ''}>Add</Button>
          </div>
          {shownError !== undefined && <p id={errorId} className={forms.error} role="alert">{shownError}</p>}
        </form>
        <h2>Running now</h2>
        <ul className={styles.list}>
          {shown.map((a) => (
            <li key={a.id}>
              <span>{agentName(a.name)}</span>
              <span>{wholeRupees(a.capital)}</span>
              {a.id === MAIN_AGENT ? (
                <small>Always on</small>
              ) : (
                <Button variant="ghost" size={28} aria-label={`Remove ${agentName(a.name)}`} disabled={saving} onClick={() => void remove(a.id)}>
                  <X size={14} aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Popover>
    </>
  )
}
