// UI-SPEC 7.13 Agent: polarbear-core's trading agent runs once per budget in the platform's list, each
// on its own paper account, and journals every session. The page shows each day as the engine serves it
// and computes nothing (D-24).

import { X } from 'lucide-react'
import { Fragment, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { AgentConfig, AgentDay, AgentDaySummary, AgentOrder } from '../data/contract.ts'
import { fetchAgentDay, fetchAgentDays, fetchAgents, MAIN_AGENT, saveAgents } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { sectorName } from '../predictions/describe.ts'
import forms from '../trading/forms.module.css'
import { agentHref, agentStatus, dayFailure, groupDigits, istClock, newAgent, saveFailure, sizeLabel, wholeRupees } from './describe.ts'
import styles from './Agent.module.css'

const ORDER_COLUMNS = 11

const show = (value: number | undefined, format: (n: number) => string) => (value === undefined ? MISSING : format(value))
const sign = (value: number | undefined) => (value === undefined ? undefined : Math.sign(value))
const orderCount = (n: number) => `${formatQty(n)} order${n === 1 ? '' : 's'}`

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.panel} aria-label={title}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {children}
    </section>
  )
}

function Fact({ label, value, valueSign }: { label: string; value: ReactNode; valueSign?: number }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd data-sign={valueSign}>{value}</dd>
    </div>
  )
}

function AddAgent({ agents, saving, onAdd }: { agents: AgentConfig[]; saving: boolean; onAdd: (agent: AgentConfig) => Promise<boolean> }) {
  const errorId = useId()
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const made = newAgent(text, agents)
    if ('error' in made) return setError(made.error)
    if (await onAdd(made.agent)) setText('')
  }

  return (
    <form className={styles.add} aria-label="Add an agent" onSubmit={submit}>
      <div className={styles.addRow}>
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
        <Button type="submit" variant="secondary" disabled={saving || text === ''}>Add an agent</Button>
      </div>
      {error !== undefined && <p id={errorId} className={forms.error} role="alert">{error}</p>}
    </form>
  )
}

function AgentCard({ agent, selected, saving, onRemove }: { agent: AgentConfig; selected: boolean; saving: boolean; onRemove?: () => void }) {
  const days = useRequest(`agent-days|${agent.id}`, () => fetchAgentDays(agent.id))
  const latest = days.data?.items[0]
  return (
    <li className={styles.card} data-removable={onRemove !== undefined || undefined}>
      <Link to={agentHref(agent.id)} className={styles.cardLink} aria-current={selected ? 'true' : undefined}>
        <span className={styles.cardName}>{agent.name}</span>
        <span className={styles.cardCapital}>{wholeRupees(agent.capital)}</span>
        {latest?.dayPnl !== undefined && (
          <span className={styles.cardPnl} data-sign={Math.sign(latest.dayPnl)}>{formatMoneyChange(latest.dayPnl)}</span>
        )}
        <span className={styles.cardStatus}>{days.failed ? 'Journal not loaded' : days.data ? agentStatus(latest) : '\u00a0'}</span>
      </Link>
      {onRemove && (
        <Button variant="ghost" size={28} className={styles.remove} aria-label={`Remove ${agent.name}`} disabled={saving} onClick={onRemove}>
          <X size={14} aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

/** The platform's agents, one card per budget. Only its owner sees them, and each change sends the list whole, as the engine keeps it. */
function Agents({ selected, loaded }: { selected: string; loaded: AgentConfig[] }) {
  const navigate = useNavigate()
  const [saved, setSaved] = useState<AgentConfig[]>()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string>()
  const agents = saved ?? loaded

  async function save(items: AgentConfig[]): Promise<boolean> {
    setSaving(true)
    setProblem(undefined)
    try {
      setSaved((await saveAgents(items)).items)
      return true
    } catch (error) {
      setProblem(saveFailure(error))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    if ((await save(agents.filter((a) => a.id !== id))) && id === selected) navigate(agentHref(MAIN_AGENT))
  }

  return (
    <section className={styles.panel} aria-label="Agents">
      <div className={styles.agentsHead}>
        <h2>Agents</h2>
        <AddAgent agents={agents} saving={saving} onAdd={(agent) => save([...agents, agent])} />
      </div>
      {problem !== undefined && <p className={`${styles.problem} ${forms.error}`} role="alert">{problem}</p>}
      <ul className={styles.cards}>
        {agents.map((a) => (
          <AgentCard
            key={a.id}
            agent={a}
            selected={a.id === selected}
            saving={saving}
            onRemove={a.id === MAIN_AGENT ? undefined : () => void remove(a.id)}
          />
        ))}
      </ul>
    </section>
  )
}

function SessionList({ agent, days, selected }: { agent: string; days: AgentDaySummary[]; selected?: string }) {
  if (days.length === 0) return <p className={table.empty}>The agent has not run a session yet.</p>
  return (
    <ol className={styles.sessionList}>
      {days.map((d) => (
        <li key={d.session}>
          <Link to={agentHref(agent, d.session)} className={styles.session} aria-current={d.session === selected ? 'true' : undefined}>
            <span className={styles.sessionDate}>{formatSession(d.session)}</span>
            <span className={styles.sessionState}>{d.skipped === undefined ? `Traded, ${orderCount(d.orders)}` : 'Skipped'}</span>
            {d.dayPnl !== undefined && (
              <span className={styles.sessionPnl} data-sign={Math.sign(d.dayPnl)}>{formatMoneyChange(d.dayPnl)}</span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  )
}

function OrdersTable({ orders }: { orders: AgentOrder[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Orders">
        <thead>
          <tr>
            <th className={table.num}>Rank</th>
            <th>Symbol</th>
            <th>Side</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Sized at</th>
            <th>Sector</th>
            <th className={table.num}><abbr title="The Morning Edge's calibrated chance to beat the 500 today">Chance</abbr></th>
            <th className={table.num}><abbr title="Share of its side's money">Weight</abbr></th>
            <th>Status</th>
            <th className={table.num}>Net</th>
            <th className={table.num}>Charges</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o, i) => (
            <Fragment key={i}>
              <tr>
                <td className={table.num}>{o.rank}</td>
                <td className={styles.symbol}>{o.symbol}</td>
                <td className={o.side === 'buy' ? table.buy : table.sell}>{o.side === 'buy' ? 'Buy' : 'Sell'}</td>
                <td className={table.num}>{formatQty(o.qty)}</td>
                <td className={table.num}>{formatPrice(o.price)}</td>
                <td>{sectorName(o.sector)}</td>
                <td className={table.num}>{formatShare(o.chance)}</td>
                <td className={table.num}>{formatShare(o.weight)}</td>
                <td>{o.status ?? MISSING}</td>
                <td className={table.num} data-sign={sign(o.outcome?.net)}>{show(o.outcome?.net, formatMoneyChange)}</td>
                <td className={table.num}>{show(o.outcome?.charges, formatMoney)}</td>
              </tr>
              {o.error !== undefined && (
                <tr className={styles.errorRow}>
                  <td colSpan={ORDER_COLUMNS}>{o.error}</td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Day({ day: d }: { day: AgentDay }) {
  const leftOut = Object.entries(d.leftOut ?? {})
  return (
    <>
      <section className={styles.panel} aria-label="Session">
        <div className={styles.dayHead}>
          <h2>
            <span className={styles.weekday}>{sessionWeekday(d.session)}</span> {formatSession(d.session)}
          </h2>
          <span className={styles.account}>{d.account}</span>
        </div>
        <dl className={styles.facts}>
          <Fact label="Equity" value={show(d.equity, formatMoney)} />
          <Fact label="Capital used" value={show(d.capital, formatMoney)} />
          <Fact label="Size" value={show(d.size, sizeLabel)} />
          <Fact label="Model" value={d.edgeModel === undefined ? MISSING : <Chip tone="aurora">{d.edgeModel}</Chip>} />
        </dl>
        <p className={styles.line}>Gap check: {d.gapCheck ?? MISSING}</p>
        {d.late !== undefined && <p className={styles.line}>Late: {d.late}</p>}
      </section>
      {d.brainNote !== undefined && (
        <Panel title="The brain's note">
          <div className={styles.note}>
            <p>{d.brainNote}</p>
            <p className={styles.caption}>Advisory only: the note cannot change the agent's plan.</p>
          </div>
        </Panel>
      )}
      {d.skipped !== undefined && (
        <section className={styles.panel} aria-label="Skipped">
          <div className={styles.skipped}>
            <p className={styles.skippedLead}>The agent did not trade this session</p>
            <p>{d.skipped}</p>
          </div>
        </section>
      )}
      {d.orders !== undefined && d.orders.length > 0 && (
        <Panel title="Orders">
          <OrdersTable orders={d.orders} />
        </Panel>
      )}
      {leftOut.length > 0 && (
        <Panel title="Left out">
          <ul className={styles.leftOut}>
            {leftOut.map(([symbol, reason]) => (
              <li key={symbol}>
                <span className={styles.symbol}>{symbol}</span>
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {d.lossStop && (
        <Panel title="Loss stop">
          <dl className={styles.facts}>
            <Fact label="At" value={istClock(d.lossStop.at)} />
            <Fact label="Day P&L then" value={formatMoneyChange(d.lossStop.dayPnl)} valueSign={Math.sign(d.lossStop.dayPnl)} />
          </dl>
          <p className={styles.line}>Closed: {d.lossStop.closed.length > 0 ? d.lossStop.closed.join(', ') : MISSING}</p>
        </Panel>
      )}
      {d.close && (
        <Panel title="Close">
          <dl className={styles.facts}>
            <Fact label="Equity" value={formatMoney(d.close.equity)} />
            <Fact label="Day P&L" value={formatMoneyChange(d.close.dayPnl)} valueSign={Math.sign(d.close.dayPnl)} />
            <Fact label="Charges" value={formatMoney(d.close.chargesToday)} />
          </dl>
        </Panel>
      )}
    </>
  )
}

function SelectedDay({ agent, session }: { agent: string; session: string }) {
  const day = useRequest(`${agent}|${session}`, () => fetchAgentDay(agent, session))
  if (day.failed) {
    return (
      <div className={styles.panel}>
        <ErrorState message={dayFailure(day.error)} onRetry={day.retry} />
      </div>
    )
  }
  if (!day.data) {
    return (
      <div className={styles.panel}>
        <Skeleton rows={6} />
      </div>
    )
  }
  return <Day day={day.data} />
}

/** UI-SPEC 7.13: the agent opens to the public once it has a verified track record; until then only its owner sees its page. */
export function Agent() {
  const list = useRequest('agents', fetchAgents)
  if (list.failed) return <Whole><ErrorState message="Could not load the agents." onRetry={list.retry} /></Whole>
  if (!list.data) return <Whole><Skeleton rows={6} /></Whole>
  if (!list.data.editable) {
    return (
      <Whole>
        <div className={styles.soon}>
          <h1>AI trading agent</h1>
          <p>The agent is being tested on paper money and opens once it has a verified track record.</p>
        </div>
      </Whole>
    )
  }
  return <Journal agents={list.data.items} />
}

function Whole({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={`${styles.panel} ${styles.whole}`}>{children}</div>
    </div>
  )
}

function Journal({ agents }: { agents: AgentConfig[] }) {
  const [params] = useSearchParams()
  const agent = params.get('agent') ?? MAIN_AGENT
  const days = useRequest(`agent-days|${agent}`, () => fetchAgentDays(agent))
  const session = params.get('session') ?? days.data?.items[0]?.session
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Agent</h1>
        <span className={styles.subtitle}>
          Every agent trades the same Morning Edge long-short picks, sized to its own budget, on its own paper account under
          fixed risk rules, and every trade carries its reason.
        </span>
      </header>
      <Agents selected={agent} loaded={agents} />
      <div className={styles.layout}>
        <nav className={styles.sessions} aria-label="Sessions">
          {days.failed ? (
            <ErrorState message="Could not load the agent's journal." onRetry={days.retry} />
          ) : days.data ? (
            <SessionList agent={agent} days={days.data.items} selected={session} />
          ) : (
            <Skeleton rows={6} />
          )}
        </nav>
        <div className={styles.day}>{session !== undefined && <SelectedDay agent={agent} session={session} />}</div>
      </div>
    </div>
  )
}
