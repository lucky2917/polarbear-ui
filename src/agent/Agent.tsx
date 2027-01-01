// UI-SPEC 7.13 AI agents (D-130): polarbear-core's trading agent runs once per budget in the platform's list, each on its own
// paper account, and journals every session. All of them in one table with the chosen one's day beside it, as the engine
// serves it (D-24).

import { Download } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import type { AgentConfig, AgentDaySummary } from '../data/contract.ts'
import { accounts, orders, positions, useAll, useIstDay, useNow } from '../data/live.ts'
import { fetchAgentAccounts, fetchAgentDays, fetchAgents, MAIN_AGENT, saveAgents, type AgentAccountsResult } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatMoney, formatMoneyChange, formatQty, formatSession } from '../format.ts'
import { istToday } from '../predictions/describe.ts'
import { AgentDayView } from './AgentDay.tsx'
import { AgentTable, JOURNAL_MS, ManageAgents } from './AgentTable.tsx'
import { boardOf, useSamples, type Board } from './board.tsx'
import { agentAccountsFrom, agentHref, agentName, agentTotals, isSenior, saveFailure } from './describe.ts'
import { MindView, mindOpen, ViewSwitch } from './mind/MindView.tsx'
import styles from './Agent.module.css'

const BOARD_MS = 15_000
const LEDE =
  'Every agent trades the same Morning Edge picks on its own paper account, sized to its own money.'

const everyone = () => true
const orderCount = (n: number) => `${formatQty(n)} order${n === 1 ? '' : 's'}`

/** The owner's agents worked out live from the stream, for an engine without `GET /v0/agent/accounts`. */
function StreamBoard({ agents, children }: { agents: AgentConfig[]; children: (board: Board) => ReactNode }) {
  const list = useAll(accounts)
  const held = useAll(positions)
  const placed = useAll(orders)
  const day = useIstDay()
  const now = useNow()
  const items = useMemo(() => agentAccountsFrom(agents, list, held, placed, day), [agents, list, held, placed, day])
  const board = useMemo(() => ({ items, asOfT: now }), [items, now])
  useSamples(board)
  return children(board)
}

function PolledBoard({ result, children }: { result: AgentAccountsResult | undefined; children: (board: Board) => ReactNode }) {
  const board = useMemo(() => boardOf(result), [result])
  useSamples(board)
  return children(board)
}

function SessionList({ agent, days, selected }: { agent: string; days: AgentDaySummary[]; selected?: string }) {
  if (days.length === 0) return <p className={styles.quiet}>The agent has not run a session yet.</p>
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

/**
 * The agents' paper trading today for whoever may watch it live (the owner, Pro's `liveAgents`), and for everyone else
 * what Pro holds, counted, with no stock named (D-63). `shows` picks the agents on the page.
 */
export function Agent({ shows = everyone }: { shows?: (id: string) => boolean }) {
  const list = useRequest('agents', fetchAgents)
  if (list.failed) return <Whole><ErrorState message="Could not load the agents." onRetry={list.retry} /></Whole>
  if (!list.data) return <Whole><Skeleton rows={6} /></Whole>
  if (!list.data.editable && !list.data.public) return <Teaser />
  return <Journal agents={list.data.items} editable={list.data.editable} shows={shows} />
}

function Whole({ children }: { children: ReactNode }) {
  return <div className={screen.screen}><div className={`${screen.panel} ${screen.loading}`}>{children}</div></div>
}

function Title() {
  return (
    <div className={styles.title}>
      <h1>AI agents</h1>
      <Chip tone="warn">Paper trading</Chip>
    </div>
  )
}

/** What Pro shows on this page; the engine counts it and names no stock. */
function Teaser() {
  const counts = useRequest('agent-accounts', fetchAgentAccounts).data
  const locked = counts?.state === 'locked' ? counts : undefined
  return (
    <div className={screen.screen}>
      <header className={screen.headline} aria-label="AI agents"><Title /></header>
      <p className={styles.basis}>{LEDE}</p>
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

function Figure({ label, children, note }: { label: string; children: ReactNode; note: string }) {
  return <div className={screen.figure}><dt>{label}</dt><dd>{children}</dd><dd className={screen.note}>{note}</dd></div>
}

/** The agents' day together, after charges, from their accounts as the engine reports them. */
function Head({ board, shows, children }: { board: Board; shows: (id: string) => boolean; children: ReactNode }) {
  const t = board.items && agentTotals(board.items.filter((a) => shows(a.agentId)))
  return (
    <header className={screen.headline} aria-label="AI agents">
      <div className={screen.money}>
        <Title />
        {t && (t.placed === 0 ? (
          <>
            <p className={screen.big}>No orders yet</p>
            <p className={screen.when}>today from our {formatQty(t.agents)} agents</p>
          </>
        ) : (
          <>
            <p className={screen.big} data-sign={Math.sign(t.dayPnl)} data-move><span>{formatMoneyChange(t.dayPnl)}</span></p>
            <p className={screen.when}>today across {formatQty(t.agents)} agents, after charges</p>
          </>
        ))}
      </div>
      {t && (
        <dl className={screen.figures}>
          <Figure label="Charges" note="already taken off">{formatMoney(t.charges)}</Figure>
          <Figure label="Orders filled" note="paper orders today">{formatQty(t.filled)} <small>of {formatQty(t.placed)}</small></Figure>
          <Figure label="Open positions" note="across all agents">{formatQty(t.open)}</Figure>
          <Figure label="Leverage" note="stops at 5% lost in a day">5x</Figure>
        </dl>
      )}
      <div className={screen.controls}>{children}</div>
    </header>
  )
}

/** The owner's page, or with `editable` false the read-only page whoever may watch the agents live sees. */
function Journal({ agents: loaded, editable, shows }: { agents: AgentConfig[]; editable: boolean; shows: (id: string) => boolean }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const today = istToday(useIstDay())
  const [saved, setSaved] = useState<AgentConfig[]>()
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [exporting, setExporting] = useState(false)
  const all = saved ?? loaded
  const agents = all.filter((a) => shows(a.id))
  const agent = params.get('agent') ?? MAIN_AGENT
  const days = useRequest(`agent-days|${agent}`, () => fetchAgentDays(agent), JOURNAL_MS)
  const session = params.get('session') ?? days.data?.items[0]?.session
  const polled = useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS)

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

  const page = (board: Board) => (
    <div className={screen.screen}>
      <Head board={board} shows={shows}>
        <ViewSwitch />
        <div className={screen.buttons}>
          <Button variant="secondary" onClick={() => setExporting(true)}><Download size={16} strokeWidth={1.5} aria-hidden="true" />Download trades</Button>
          {editable && (
            <ManageAgents all={all} shown={agents} saving={saving} problem={problem} onSave={save} onRemoved={(id) => id === agent && navigate(agentHref(MAIN_AGENT))} />
          )}
        </div>
      </Head>
      <p className={styles.basis}>
        {!editable && "Watching PolarBear's paper agents live. "}
        {LEDE} Since 4 Nov 2026 each trades five times that, so profits and losses are five times bigger.
      </p>
      <ExportDialog
        open={exporting}
        onClose={() => setExporting(false)}
        initial={agent}
        sources={agents.map((a) => ({ id: a.id, name: agentName(a.name), journal: !isSenior(a.id), accountId: editable ? board.items?.find((b) => b.agentId === a.id)?.accountId : undefined }))}
      />
      {mindOpen(params) ? (
        <div className={`${screen.panel} ${styles.mind}`}><MindView /></div>
      ) : (
        <div className={`${screen.columns} ${styles.columns}`} data-detail>
          <div className={screen.detail}>
            <AgentTable agents={agents} selected={agent} board={board} today={today} />
            <nav className={`${screen.panel} ${styles.sessions}`} aria-label="Sessions">
              <h2>Sessions</h2>
              {days.failed ? (
                <ErrorState message="Could not load the agent's journal." onRetry={days.retry} />
              ) : days.data ? (
                <SessionList agent={agent} days={days.data.items} selected={session} />
              ) : (
                <Skeleton rows={4} />
              )}
            </nav>
          </div>
          <AgentDayView
            agent={agent}
            name={agentName(agents.find((a) => a.id === agent)?.name ?? agent)}
            session={session}
            today={today}
            live={board.items?.find((a) => a.agentId === agent)}
            owner={editable}
          />
        </div>
      )}
    </div>
  )
  return editable && polled.data?.state === 'missing' ? <StreamBoard agents={all}>{page}</StreamBoard> : <PolledBoard result={polled.data}>{page}</PolledBoard>
}
