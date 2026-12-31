// UI-SPEC 7.13 Agent: polarbear-core's trading agent runs once per budget in the platform's list, each
// on its own paper account, and journals every session. The page shows each day as the engine serves it
// and computes nothing (D-24).

import { Download, X } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Chip } from '../components/Chip.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { AgentAccount, AgentConfig, AgentDay, AgentDaySummary, AgentOrder, AgentPosition, Point } from '../data/contract.ts'
import { accounts, orders, positions, useAll, useIstDay, useKey, useNow } from '../data/live.ts'
import { KeyedStore } from '../data/store.ts'
import {
  fetchAgentAccounts,
  fetchAgentDay,
  fetchAgentDays,
  fetchAgents,
  fetchTrades,
  MAIN_AGENT,
  saveAgents,
  type AgentAccountsResult,
} from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { sparkPoints } from '../portfolio/curve.ts'
import { istToday, sectorName } from '../predictions/describe.ts'
import forms from '../trading/forms.module.css'
import { MindView, mindOpen, ViewSwitch } from './mind/MindView.tsx'
import { Loaded } from '../trading/Paged.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import {
  addSample,
  agentName,
  agentAccountsFrom,
  agentHref,
  agentStatus,
  agentTotals,
  dayFailure,
  groupDigits,
  isSenior,
  istClock,
  liveState,
  newAgent,
  refusal,
  saveFailure,
  sizeLabel,
  wholeRupees,
} from './describe.ts'
import styles from './Agent.module.css'

const ORDER_COLUMNS = 11
const BOARD_MS = 15_000
// The journal changes twice a day, at the morning orders and after the close, and the engine reads it from files.
const JOURNAL_MS = 60_000
const SPARK = { width: 144, height: 24 }

// Collected while the app is open, so a sparkline keeps its morning when the page is left and opened again.
const samples = new KeyedStore<Point[]>()

/** The board's live numbers by agent, the engine's time for them, or a quiet line saying why there are none. */
export type Board = { items?: AgentAccount[]; asOfT?: number; note?: string }

const BOARD_NOTES = {
  missing: 'Live numbers are not available yet.',
  locked: 'Live AI trading is part of Pro.',
  failed: 'Could not load the live numbers. Trying again in 15 s.',
} as const

export function boardOf(result: AgentAccountsResult | undefined): Board {
  if (result === undefined) return {}
  if (result.state === 'ready') return { items: result.accounts.items, asOfT: result.accounts.asOfT }
  return { note: BOARD_NOTES[result.state] }
}

const everyone = () => true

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

function Sparkline({ agentId }: { agentId: string }) {
  const values = (useKey(samples, agentId) ?? []).map((p) => p.value)
  const line = sparkPoints(values, SPARK.width, SPARK.height)
  return (
    <svg
      className={styles.spark}
      viewBox={`0 0 ${SPARK.width} ${SPARK.height}`}
      preserveAspectRatio="none"
      data-sign={Math.sign(values.at(-1) ?? 0)}
      role="img"
      aria-label="Day P&L since this page opened"
    >
      {line && <polyline points={line} vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}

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

type CardProps = { agent: AgentConfig; selected: boolean; saving: boolean; onRemove?: () => void; board: Board; today: string }

function AgentCard({ agent, selected, saving, onRemove, board, today }: CardProps) {
  // The AI Trader keeps its own journal, so its slots have no sessions here.
  const journaled = !isSenior(agent.id)
  const days = useRequest(journaled ? `agent-days|${agent.id}` : undefined, () => fetchAgentDays(agent.id), JOURNAL_MS)
  const latest = days.data?.items[0]
  // Asked for only once the journal lists today, so a day core has not written yet is never a failed request.
  const journal = useRequest(latest?.session === today ? `agent-today|${agent.id}|${today}` : undefined, () => fetchAgentDay(agent.id, today), JOURNAL_MS)
  const live = board.items?.find((a) => a.agentId === agent.id)
  return (
    <li className={styles.card} data-removable={onRemove !== undefined || undefined}>
      <Link to={agentHref(agent.id)} className={styles.cardLink} aria-current={selected ? 'true' : undefined}>
        <span className={styles.cardName}>{agentName(agent.name)}</span>
        <span className={styles.cardCapital}>{wholeRupees(agent.capital)}</span>
        {latest?.dayPnl !== undefined && (
          <span className={styles.cardPnl} data-sign={Math.sign(latest.dayPnl)}>{formatMoneyChange(latest.dayPnl)}</span>
        )}
        {journaled && <span className={styles.cardStatus}>{days.failed ? 'Journal not loaded' : days.data ? agentStatus(latest) : '\u00a0'}</span>}
        <Today agentId={agent.id} live={live} state={liveState(live, journal.data, board.asOfT ?? 0)} />
      </Link>
      {onRemove && (
        <Button variant="ghost" size={28} className={styles.remove} aria-label={`Remove ${agentName(agent.name)}`} disabled={saving} onClick={onRemove}>
          <X size={14} aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

type AgentsProps = {
  selected: string
  loaded: AgentConfig[]
  editable: boolean
  board: Board
  /** The agents this page shows; a change still sends the list whole. */
  shows: (id: string) => boolean
  title?: string
  /** Under the title: what the panel is, in a line. */
  children?: ReactNode
}

/** The platform's agents, one card per budget with its live day. Only its owner may change them, and each change sends the list whole, as the engine keeps it. */
export function Agents({ selected, loaded, editable, board, shows, title = 'Agents', children }: AgentsProps) {
  const navigate = useNavigate()
  const today = istToday(useIstDay())
  const [saved, setSaved] = useState<AgentConfig[]>()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string>()
  const agents = saved ?? loaded

  useEffect(() => {
    if (board.asOfT === undefined) return
    for (const a of board.items ?? []) {
      const before = samples.get(a.agentId) ?? []
      const after = addSample(before, board.asOfT, a.dayPnl)
      if (after !== before) samples.set(a.agentId, after)
    }
  }, [board])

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
    <section className={styles.panel} aria-label={title}>
      <div className={styles.agentsHead}>
        <h2>{title}</h2>
        {editable && <AddAgent agents={agents} saving={saving} onAdd={(agent) => save([...agents, agent])} />}
      </div>
      {problem !== undefined && <p className={`${styles.problem} ${forms.error}`} role="alert">{problem}</p>}
      {children}
      {board.note !== undefined && <p className={styles.boardNote}>{board.note}</p>}
      <ul className={styles.cards}>
        {agents.filter((a) => shows(a.id)).map((a) => (
          <AgentCard
            key={a.id}
            agent={a}
            selected={a.id === selected}
            saving={saving}
            onRemove={!editable || a.id === MAIN_AGENT ? undefined : () => void remove(a.id)}
            board={board}
            today={today}
          />
        ))}
      </ul>
    </section>
  )
}

/** The owner's agents worked out live from the stream, for an engine without `GET /v0/agent/accounts`. */
function StreamBoard({ agents, children }: { agents: AgentConfig[]; children: (board: Board) => ReactNode }) {
  const list = useAll(accounts)
  const held = useAll(positions)
  const placed = useAll(orders)
  const day = useIstDay()
  const now = useNow()
  const items = useMemo(() => agentAccountsFrom(agents, list, held, placed, day), [agents, list, held, placed, day])
  const board = useMemo(() => ({ items, asOfT: now }), [items, now])
  return children(board)
}

function OpenPositions({ held }: { held: AgentPosition[] }) {
  if (held.length === 0) return <p className={table.empty}>No open positions.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Open positions">
        <thead>
          <tr>
            <th>Symbol</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Avg price</th>
            <th className={table.num}>LTP</th>
            <th className={table.num}>P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {held.map((p) => (
            <tr key={p.symbol}>
              <td className={styles.symbol}>{p.symbol}</td>
              <td className={table.num} data-sign={Math.sign(p.qty)}>{formatQty(p.qty)}</td>
              <td className={table.num}>{formatPrice(p.avgPrice)}</td>
              <td className={table.num}>{formatPrice(p.ltp)}</td>
              <td className={table.num} data-sign={Math.sign(p.pnl)}>{formatMoneyChange(p.pnl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The account's fills today; the engine lets only the owner read an agent's account. */
function Fills({ accountId }: { accountId: string }) {
  const day = useIstDay()
  const fills = useRequest(`agent-fills|${accountId}|${day}`, () => fetchTrades({ account: accountId, from: day }), BOARD_MS)
  return (
    <Panel title="Executed trades today">
      <Loaded request={fills} failed="Could not load the executed trades.">
        {({ items, next }) =>
          items.length === 0 ? (
            <p className={table.empty}>No executed trades yet today.</p>
          ) : (
            <>
              <TradesTable trades={items} today={day} />
              {next !== null && <p className={`${styles.caption} ${styles.more}`}>The newest {items.length} executed trades.</p>}
            </>
          )
        }
      </Loaded>
    </Panel>
  )
}

/** The selected agent's live day; a panel with nothing to show is left out. */
function LiveDay({ live, owner }: { live?: AgentAccount; owner: boolean }) {
  if (live === undefined) return null
  return (
    <div className={styles.liveDay}>
      <Panel title="Open positions">
        <OpenPositions held={live.positions} />
      </Panel>
      {owner && <Fills accountId={live.accountId} />}
    </div>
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
            <th className={table.num}>Reference price</th>
            <th>Sector</th>
            <th className={table.num}><abbr title="The Morning Edge's calibrated chance to beat the 500 today">Probability</abbr></th>
            <th className={table.num}><abbr title="Share of its side's money">Weight</abbr></th>
            <th>Status</th>
            <th className={table.num}>Net P&amp;L</th>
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
              {o.error !== undefined && <RefusedRow error={o.error} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RefusedRow({ error }: { error: string }) {
  const { text, code } = refusal(error)
  return (
    <tr className={styles.errorRow}>
      <td colSpan={ORDER_COLUMNS} title={code}>{text}</td>
    </tr>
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
          <span className={styles.account}>{agentName(d.account)}</span>
        </div>
        <dl className={styles.facts}>
          <Fact label="Equity" value={show(d.equity, formatMoney)} />
          <Fact label="Capital used" value={show(d.capital, formatMoney)} />
          <Fact label="Size" value={show(d.size, sizeLabel)} />
        </dl>
        <p className={styles.line}>Opening gap check: {d.gapCheck ?? MISSING}</p>
        {d.late !== undefined && <p className={styles.line}>Late: {d.late}</p>}
      </section>
      {d.brainNote !== undefined && (
        <Panel title="AI note">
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
        <Panel title="Not traded">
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
        <Panel title="Daily loss limit">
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

/** Today's journal is read again as the agents write it, so its orders arrive while the page is open. */
function SelectedDay({ agent, session }: { agent: string; session: string }) {
  const today = istToday(useIstDay())
  const day = useRequest(`${agent}|${session}`, () => fetchAgentDay(agent, session), session === today ? JOURNAL_MS : undefined)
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

const LEDE =
  'Every agent trades the same Morning Edge long-short picks, sized to its own budget, on its own paper account under fixed risk rules, and every trade carries its reason.'

/**
 * UI-SPEC 7.13, now AI agents (D-119): the agents' paper trading today for whoever may watch it live (the
 * owner, Pro's `liveAgents`), and for everyone else what Pro holds, counted, with no stock named (D-63). `shows` picks
 * the agents on the page.
 */
export function Agent({ shows = everyone }: { shows?: (id: string) => boolean }) {
  const list = useRequest('agents', fetchAgents)
  if (list.failed) return <Whole><ErrorState message="Could not load the agents." onRetry={list.retry} /></Whole>
  if (!list.data) return <Whole><Skeleton rows={6} /></Whole>
  if (!list.data.editable && !list.data.public) return <Teaser />
  return <Journal agents={list.data.items} editable={list.data.editable} shows={shows} />
}

function Whole({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={`${styles.panel} ${styles.whole}`}>{children}</div>
    </div>
  )
}

const kicker = (
  <>
    <Chip tone="warn">Paper trading</Chip>
    <span>AI agents on paper money</span>
  </>
)

/** What Pro shows on this page; the engine counts it and names no stock. */
function Teaser() {
  const counts = useRequest('agent-accounts', fetchAgentAccounts).data
  const locked = counts?.state === 'locked' ? counts : undefined
  return (
    <div className={styles.page}>
      <Hero
        label="AI agents"
        kicker={kicker}
        title="AI agents"
        lede={LEDE}
      />
      <section aria-label="What Pro shows" className={styles.teaser}>
        <MindOutline agents={locked?.agents ?? 0} />
        <ProLock
          what="Watch our agents trade live"
          holds={[
            'Every order as it happens, with the reason it was placed',
            "Each agent's positions and the day's profit or loss after charges, losses included",
            'Agent Mind: a live map from the data to the screens, the basket and the orders',
            'A replay of the whole day after the close',
          ]}
        />
      </section>
    </div>
  )
}

/** The shape of Agent Mind without a word of it: four inputs, the plan, and a column per agent. */
function MindOutline({ agents }: { agents: number }) {
  const columns = Math.min(Math.max(agents, 1), 8)
  const x = (i: number) => 40 + (i * 520) / Math.max(columns - 1, 1)
  return (
    <svg className={styles.outline} viewBox="0 0 600 260" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <rect key={`in${i}`} x={60 + i * 130} y={8} width={92} height={28} rx={6} />)}
      {[0, 1, 2, 3].map((i) => <path key={`l${i}`} d={`M${106 + i * 130} 36 C ${106 + i * 130} 60, 300 50, 300 76`} />)}
      <rect x={230} y={76} width={140} height={34} rx={6} data-plan />
      {Array.from({ length: columns }, (_, i) => (
        <g key={i}>
          <path d={`M300 110 C 300 130, ${x(i)} 124, ${x(i)} 146`} />
          <rect x={x(i) - 26} y={146} width={52} height={22} rx={5} />
          {[0, 1, 2].map((k) => <circle key={k} cx={x(i)} cy={186 + k * 22} r={4} />)}
        </g>
      ))}
    </svg>
  )
}

/** The page's one number: the agents' day together, after charges, from their accounts as the engine reports them. */
function DayFigure({ board, shows }: { board: Board; shows: (id: string) => boolean }) {
  if (!board.items) return null
  const t = agentTotals(board.items.filter((a) => shows(a.agentId)))
  if (t.placed === 0) return <HeroFigure value="No orders yet" words={`today from our ${formatQty(t.agents)} agents.`} />
  return (
    <HeroFigure
      value={formatMoneyChange(t.dayPnl)}
      sign={Math.sign(t.dayPnl)}
      words={`today across ${formatQty(t.agents)} agents, after ${formatMoney(t.charges)} of charges: ${formatQty(t.placed)} paper orders, ${formatQty(t.filled)} filled.`}
    />
  )
}

/** The owner's page, or with `editable` false the read-only page whoever may watch the agents live sees. */
function Journal({ agents, editable, shows }: { agents: AgentConfig[]; editable: boolean; shows: (id: string) => boolean }) {
  const [params] = useSearchParams()
  const agent = params.get('agent') ?? MAIN_AGENT
  const days = useRequest(`agent-days|${agent}`, () => fetchAgentDays(agent), JOURNAL_MS)
  const session = params.get('session') ?? days.data?.items[0]?.session
  const polled = useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS)
  const [exporting, setExporting] = useState(false)
  const page = (board: Board) => (
    <div className={styles.page}>
      <Hero
        label="AI agents"
        kicker={<>{kicker}{!editable && <span>Watching PolarBear's paper agents live</span>}</>}
        title="AI agents"
        figure={<DayFigure board={board} shows={shows} />}
        lede={LEDE}
        aside={
          <aside className={styles.leverage} aria-label="Leverage">
            <strong>5x leverage</strong>
            <span>
              From 4 Nov 2026 every agent trades five times its own money: ₹10,00,000 trades about ₹48.5 lakh. Profits and losses are five times
              bigger too, and each agent stops for the day once it loses 5% of its own money.
            </span>
          </aside>
        }
      />
      <div className={styles.views}>
        <Button variant="secondary" onClick={() => setExporting(true)}><Download size={16} strokeWidth={1.5} aria-hidden="true" />Download trades</Button>
        <ViewSwitch />
      </div>
      <ExportDialog
        open={exporting}
        onClose={() => setExporting(false)}
        initial={agent}
        sources={agents.filter((a) => shows(a.id)).map((a) => ({ id: a.id, name: agentName(a.name), journal: !isSenior(a.id), accountId: editable ? board.items?.find((b) => b.agentId === a.id)?.accountId : undefined }))}
      />
      {mindOpen(params) ? (
        <div className={styles.panel}>
          <MindView />
        </div>
      ) : (
        <>
          <Agents selected={agent} loaded={agents} editable={editable} board={board} shows={shows} />
          <LiveDay live={board.items?.find((a) => a.agentId === agent)} owner={editable} />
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
        </>
      )}
    </div>
  )
  return editable && polled.data?.state === 'missing' ? <StreamBoard agents={agents}>{page}</StreamBoard> : page(boardOf(polled.data))
}
