// D-118, D-132: the AI Trader's page, one screen at a time. It trades its own paper book on 8 budget slots, and the page
// shows the desk at work from the events core writes: the live map, its portfolios and plan, its tickets and evidence, and
// the rule-based agents. A part chosen on the map narrows the tickets and the evidence too. Moves are in percent; no
// exchange price is shown (design 4.12).

import { Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AgentTable } from '../agent/AgentTable.tsx'
import { boardOf, useSamples, type Board } from '../agent/board.tsx'
import { agentTotals, isSenior, wholeRupees } from '../agent/describe.ts'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { AgentConfig } from '../data/contract.ts'
import { fetchAgentAccounts, fetchAgents } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatQty, formatShare, formatTime, MISSING, plainReport } from '../format.ts'
import { istToday } from '../predictions/describe.ts'
import { ArchitectureMap } from './ArchitectureMap.tsx'
import { LegendAgents } from './LegendAgents.tsx'
import { NODES, seniorState, type NodeId, type ReceiptView, type SeniorState, type TicketView } from './model.ts'
import { useSenior } from './useSenior.ts'
import styles from './Senior.module.css'

const COMPLIANCE = "PolarBear's AI, paper trading. Not investment advice."
const BOARD_MS = 15_000
const ACTIVITY_MAX = 30
const LEDE = 'It reads the market, asks our research tools, and writes a ticket with its reason before every trade.'
const NOTHING = seniorState([])
const LABEL = new Map<string, string>(NODES.map((n) => [n.id, n.label]))
const label = (id: NodeId) => LABEL.get(id) ?? id

/** The product a receipt came from, named as on the map. */
const productOf = (r: ReceiptView) => r.nodes.filter((id) => id.startsWith('p_')).map(label)[0] ?? r.product ?? 'Product'

const VIEWS = [{ value: 'desk', label: 'Live desk' }, { value: 'books', label: 'Portfolios' }, { value: 'tickets', label: 'Tickets' }, { value: 'rules', label: 'Rule-based' }] as const
type View = (typeof VIEWS)[number]['value']

const capitalised = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
const took = (ms: number) => (ms < 1_000 ? `${ms} ms` : `${(ms / 1_000).toFixed(1)} s`)

const DAY: Record<string, { text: string; tone: 'aurora' | 'muted' | 'down' }> = {
  running: { text: 'Working', tone: 'aurora' },
  done: { text: 'Day closed', tone: 'muted' },
  failed: { text: 'Stopped', tone: 'down' },
  skipped: { text: 'Skipped', tone: 'muted' },
}

function DayChip({ state, live }: { state: SeniorState; live: boolean }) {
  // A past day whose root is still open is one core never closed: it stopped, it is not working.
  const day = !state.day
    ? { text: live ? 'Starts at 08:40' : 'No session', tone: 'muted' as const }
    : state.day.state === 'running' && !live ? { text: 'Did not close', tone: 'muted' as const } : DAY[state.day.state]
  return <Chip tone={day.tone}>{day.text}</Chip>
}

type HeadProps = { chip?: ReactNode; figure?: ReactNode; figures?: ReactNode; children?: ReactNode }

function Head({ chip, figure, figures, children }: HeadProps) {
  return (
    <Hero
      label="AI Trader"
      kicker={<><Chip tone="warn">Paper trading</Chip>{chip}</>}
      title="AI Trader"
      figure={figure}
      figures={figures}
      lede={<>{LEDE} <strong className={styles.compliance}>{COMPLIANCE}</strong></>}
      aside={children}
    />
  )
}

type DeskProps = {
  state: SeniorState
  loaded: boolean
  live: boolean
  selected?: NodeId
  onSelect: (id: NodeId | undefined) => void
  children?: ReactNode
}

/** The map with what it is showing now, and the last few flows under it. */
function Desk({ state, loaded, live, selected, onSelect, children }: DeskProps) {
  const last = state.flows.at(-1)
  const shown = state.flows.filter((f) => selected === undefined || f.from === selected || f.to === selected).slice(-ACTIVITY_MAX).reverse()
  return (
    <section className={`${screen.panel} ${styles.desk}`} aria-label="The AI Trader at work">
      <div className={styles.deskHead}>
        {last && <p className={styles.status} data-live={live || undefined}>{live ? 'Live' : 'Recorded'}<span>last flow {formatTime(last.t)}</span></p>}
        {state.flows.length > 0 && (selected === undefined ? (
          <p>Choose a part to see only what passed through it.</p>
        ) : (
          <>
            <p>Only what passed through <strong>{label(selected)}</strong>, here and in its tickets and evidence.</p>
            <Button variant="ghost" size={28} onClick={() => onSelect(undefined)}>Show all</Button>
          </>
        ))}
        {loaded && state.flows.length === 0 && (
          <p>{live ? 'The AI Trader starts at 08:40 on trading days; its activity shows here as it works.' : 'The AI Trader wrote nothing for this session.'}</p>
        )}
        {children}
      </div>
      <div className={styles.deskBody}>
        <div className={styles.map}>
          <ArchitectureMap nodes={state.nodes} flows={state.flows} loaded={loaded} selected={selected} onSelect={(id) => onSelect(selected === id ? undefined : id)} />
        </div>
        {state.flows.length > 0 && (
          <section aria-label="Activity" className={styles.activity} tabIndex={0}>
            <ol>
              {shown.map((f, i) => (
                <li key={`${f.t}-${i}`} data-failed={f.failed || undefined}>
                  <time>{formatTime(f.t)}</time>
                  <span className={styles.route}>{label(f.from)} → {label(f.to)}</span>
                  <span className={styles.said} title={f.label}>{f.label}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </section>
  )
}

function Plan({ plan }: { plan: SeniorState['plan'] }) {
  const plain = plan.multiplier === null && plan.vetoes.length === 0 && plan.sleeve.length === 0
  return (
    <section aria-label="The plan">
      <h2 className={styles.part}>Today's plan</h2>
      {plain ? (
        <p className={styles.empty}>{plan.note ?? 'The plan is ready by 09:06.'}</p>
      ) : (
        <div className={styles.plan}>
          <dl className={styles.facts}>
            <div>
              <dt>Core allocation</dt>
              <dd>{plan.multiplier === null ? MISSING : `${plan.multiplier.toLocaleString('en-IN', { maximumFractionDigits: 2 })} of the 4x core portfolio`}</dd>
            </div>
            <div>
              <dt>Exclusions</dt>
              <dd>{plan.vetoes.length}</dd>
            </div>
            <div>
              <dt>Satellite trades</dt>
              <dd>{plan.sleeve.length}</dd>
            </div>
          </dl>
          {plan.note && <p className={styles.note}>{plan.note}</p>}
          {plan.vetoes.length > 0 && (
            <ul className={styles.calls} aria-label="Exclusions">
              {plan.vetoes.map((v) => (
                <li key={v.symbol}><strong>{v.symbol}</strong><span>{v.reason || MISSING}</span></li>
              ))}
            </ul>
          )}
          {plan.sleeve.length > 0 && (
            <ul className={styles.calls} aria-label="Satellite trades">
              {plan.sleeve.map((c) => (
                <li key={`${c.symbol}-${c.side}`}>
                  <strong>{c.symbol}</strong>
                  <span>{[c.side === 'sell' ? 'Sell short' : c.side && capitalised(c.side), c.rupees === undefined ? undefined : wholeRupees(c.rupees * 100)].filter(Boolean).join(', ')}</span>
                  {c.why && <span>{c.why}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

function Why({ why, receipts, onReceipt }: { why: TicketView['why'] } & Pick<TicketProps, 'receipts' | 'onReceipt'>) {
  if (why.length === 0) return <>{MISSING}</>
  return (
    <ul className={styles.why}>
      {why.map((reason, i) => {
        const receipt = reason.receipt === undefined ? undefined : receipts.get(reason.receipt)
        return <li key={`${i}-${reason.text}`}>{receipt ? <button type="button" onClick={() => onReceipt(receipt.id)}>{productOf(receipt)} evidence</button> : reason.text}</li>
      })}
    </ul>
  )
}

type TicketProps = { ticket: TicketView; receipts: ReadonlyMap<string, ReceiptView>; slotName: (agent?: string) => string; onReceipt: (id: string) => void }

function Ticket({ ticket: t, receipts, slotName, onReceipt }: TicketProps) {
  // Core tickets carry no sleeve risk, and a sleeve's risk is each slot's own, so it is given for the slot shown.
  const risk = t.part !== 'sleeve' ? undefined
    : typeof t.riskUsed === 'number' ? `${formatShare(t.riskUsed, 0)} of the daily satellite loss limit on ${slotName(t.slot)}` : (t.riskUsed ?? MISSING)
  return (
    <article className={styles.ticket} aria-label={`Ticket ${t.ticketId ?? t.id}`} data-deviation={t.deviation ? '' : undefined}>
      <header className={styles.ticketHead}>
        <span className={styles.action}>{t.action ? capitalised(t.action) : 'Ticket'}</span>
        {t.symbol && <strong>{t.symbol}</strong>}
        {t.part && <Chip tone={t.part === 'sleeve' ? 'aurora' : 'muted'}>{t.part === 'sleeve' ? 'Satellite' : 'Core'}</Chip>}
        {t.deviation && <Chip tone="warn">Rule override</Chip>}
        <span className={styles.slots}>on {formatQty(t.slots)} portfolio{t.slots === 1 ? '' : 's'}</span>
        <time>{formatTime(t.t)}</time>
      </header>
      <p className={styles.what}>{t.what ?? MISSING}</p>
      <dl className={styles.ticketFacts}>
        <div><dt>Why</dt><dd><Why why={t.why} receipts={receipts} onReceipt={onReceipt} /></dd></div>
        <div><dt>Expected outcome</dt><dd>{t.expect ?? MISSING}</dd></div>
        <div><dt>Invalidated if</dt><dd>{t.wrongIf ?? MISSING}</dd></div>
        <div><dt>Position size</dt><dd>{t.sizeReason ?? MISSING}</dd></div>
        {risk !== undefined && <div><dt>Risk used</dt><dd>{risk}</dd></div>}
        {t.deviation && <div data-deviation=""><dt>Rule override</dt><dd>{t.deviation}</dd></div>}
        <div><dt>Result</dt><dd>{t.result ?? 'Awaiting the risk check'}</dd></div>
      </dl>
    </article>
  )
}

function Receipt({ receipt: r }: { receipt: ReceiptView }) {
  return (
    <article className={styles.ticket} aria-label={`Evidence ${r.id}`}>
      <header className={styles.ticketHead}>
        <span className={styles.action}>{productOf(r)}</span>
        <Checked ok={r.ok} />
        <time>{formatTime(r.t)}</time>
      </header>
      <dl className={styles.ticketFacts}>
        <div><dt>Asked</dt><dd>{r.input ?? MISSING}</dd></div>
        <div><dt>Answer</dt><dd>{r.output ?? MISSING}</dd></div>
        <div><dt>Took</dt><dd>{r.ms === undefined ? MISSING : took(r.ms)}</dd></div>
      </dl>
    </article>
  )
}

function Checked({ ok }: { ok?: boolean }) {
  return ok === undefined ? <span className={styles.slots}>Waiting</span> : <Chip tone={ok ? 'up' : 'down'}>{ok ? 'OK' : 'Failed'}</Chip>
}

type RowsProps<T> = { items: T[]; chosen?: string; onChoose: (id: string) => void }

function TicketRows({ items, chosen, onChoose }: RowsProps<TicketView>) {
  return (
    <table className={`${table.table} ${screen.table}`} aria-label="Trade tickets">
      <thead>
        <tr><th scope="col">Trade</th><th scope="col" data-hide="small">Part</th><th scope="col" className={table.num} data-hide="phone">Portfolios</th><th scope="col">Result</th><th scope="col" className={table.num}>Time</th></tr>
      </thead>
      <tbody>
        {items.map((t) => (
          <tr key={t.id} aria-selected={t.id === chosen} onClick={() => onChoose(t.id)}>
            <td>
              <button type="button" className={screen.pick}>{[t.action && capitalised(t.action), t.symbol].filter(Boolean).join(' ') || 'Ticket'}</button>
              {t.deviation && <small className={styles.override}>Rule override</small>}
            </td>
            <td data-hide="small">{t.part === undefined ? MISSING : t.part === 'sleeve' ? 'Satellite' : 'Core'}</td>
            <td className={table.num} data-hide="phone">{formatQty(t.slots)}</td>
            <td className={styles.clip}>{t.result?.replace(`${t.action} ${t.symbol}: `, '') ?? 'Awaiting the risk check'}</td>
            <td className={table.num}>{formatTime(t.t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ReceiptRows({ items, chosen, onChoose }: RowsProps<ReceiptView>) {
  return (
    <table className={`${table.table} ${screen.table}`} aria-label="Evidence">
      <thead>
        <tr><th scope="col">Product</th><th scope="col">Asked</th><th scope="col" data-hide="small">Status</th><th scope="col" className={table.num} data-hide="phone">Took</th><th scope="col" className={table.num}>Time</th></tr>
      </thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id} aria-selected={r.id === chosen} onClick={() => onChoose(r.id)}>
            <td><button type="button" className={screen.pick}>{productOf(r)}</button></td>
            <td className={styles.clip}>{r.input ?? MISSING}</td>
            <td data-hide="small"><Checked ok={r.ok} /></td>
            <td className={table.num} data-hide="phone">{r.ms === undefined ? MISSING : took(r.ms)}</td>
            <td className={table.num}>{formatTime(r.t)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type Kind = 'tickets' | 'evidence'
type TicketsProps = { state: SeniorState; selected?: NodeId; onSelect: (id: NodeId | undefined) => void }

/** Every ticket and every answer behind it, in short rows, with the chosen one written out beside them. */
function Tickets({ state, selected, onSelect }: TicketsProps) {
  const [kind, setKind] = useState<Kind>('tickets')
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<{ tickets?: string; evidence?: string }>({})
  const wanted = search.trim().toLowerCase()
  const passed = (item: TicketView | ReceiptView, ...words: (string | undefined)[]) =>
    (selected === undefined || item.nodes.includes(selected)) && (wanted === '' || words.some((w) => w?.toLowerCase().includes(wanted)))
  const tickets = state.tickets.filter((t) => passed(t, t.symbol, t.what, t.action))
  const receipts = state.receipts.filter((r) => passed(r, productOf(r), r.input, r.output))
  const byId = new Map(state.receipts.map((r) => [r.id, r]))
  const names = new Map(state.slots.map((s) => [s.agent, s.label]))
  const ticket = tickets.find((t) => t.id === chosen.tickets) ?? tickets[0]
  const receipt = receipts.find((r) => r.id === chosen.evidence) ?? receipts[0]
  const shown = kind === 'tickets' ? tickets : receipts
  const what = kind === 'tickets' ? 'tickets' : 'evidence'

  function openReceipt(id: string) {
    setKind('evidence')
    setChosen({ ...chosen, evidence: id })
    setSearch('')
    onSelect(undefined)
  }

  return (
    <div className={screen.columns} data-detail="">
      <section className={screen.panel} aria-label={kind === 'tickets' ? 'Trade tickets' : 'Evidence log'}>
        <div className={screen.panelHead}>
          <Tabs label="Tickets and evidence" value={kind} onChange={setKind} tabs={[{ value: 'tickets', label: 'Tickets', count: state.tickets.length }, { value: 'evidence', label: 'Evidence', count: state.receipts.length }]} />
        </div>
        <div className={screen.tools}>
          <label className={screen.search}>
            <Search size={15} strokeWidth={1.5} aria-hidden="true" />
            <input type="search" aria-label={`Search the ${what}`} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <select className={screen.select} aria-label="Passed through" value={selected ?? ''} onChange={(e) => onSelect(NODES.find((n) => n.id === e.target.value)?.id)}>
            <option value="">Every part</option>
            {NODES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <span className={screen.count}>{formatQty(shown.length)} shown</span>
        </div>
        <div className={screen.body}>
          {shown.length === 0 ? (
            <p className={screen.none}>{wanted !== '' ? 'Nothing matches your search.' : selected === undefined ? `No ${what} yet.` : `No ${what} passed through ${label(selected)}.`}</p>
          ) : kind === 'tickets' ? (
            <TicketRows items={tickets} chosen={ticket?.id} onChoose={(id) => setChosen({ ...chosen, tickets: id })} />
          ) : (
            <ReceiptRows items={receipts} chosen={receipt?.id} onChoose={(id) => setChosen({ ...chosen, evidence: id })} />
          )}
        </div>
      </section>
      <section className={`${screen.panel} ${styles.reading}`} aria-label="Details" tabIndex={0}>
        {kind === 'tickets'
          ? ticket && <Ticket ticket={ticket} receipts={byId} slotName={(agent) => (agent && names.get(agent)) ?? 'its portfolio'} onReceipt={openReceipt} />
          : receipt && <Receipt receipt={receipt} />}
        {shown.length === 0 && <p className={styles.empty}>Choose a row to read it in full.</p>}
      </section>
    </div>
  )
}

function Wisdom({ lines }: { lines: SeniorState['wisdom'] }) {
  return (
    <section aria-label="Trading principles">
      <h2 className={styles.part}>Trading principles</h2>
      {lines.length === 0 ? <p className={styles.empty}>The trading principles arrive with the day's plan at 08:40.</p> : (
        <>
          <p className={styles.caption}>What our own tests say worked. A trade against a principle needs a rule override on its ticket, and is scored as one.</p>
          <ol className={styles.wisdom}>
            {lines.map((w) => (
              <li key={w.id}><span>{plainReport(w.text)}</span>{w.evidence && <span className={styles.evidence}>{w.evidence}</span>}</li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

function Books({ agents, state, board }: { agents: AgentConfig[]; state: SeniorState; board: Board }) {
  return (
    <div className={screen.columns} data-detail="">
      <AgentTable label="Portfolios" agents={agents} board={board} />
      <div className={`${screen.panel} ${styles.reading}`} role="group" aria-label="What guides them" tabIndex={0}>
        <Plan plan={state.plan} />
        <Wisdom lines={state.wisdom} />
      </div>
    </div>
  )
}

/** The page for whoever may watch the agents live: the owner, Pro, or everyone while they are public (D-63). */
function Live({ session, agents: all }: { session: string; agents: AgentConfig[] }) {
  const feed = useSenior(session)
  const answer = useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS).data
  const board = useMemo(() => boardOf(answer), [answer])
  useSamples(board)
  const [selected, setSelected] = useState<NodeId>()
  const [view, setView] = useState<View>('desk')
  const agents = all.filter((a) => isSenior(a.id))
  const held = board.items?.filter((a) => isSenior(a.agentId)) ?? []
  const t = held.length > 0 ? agentTotals(held) : undefined
  return (
    <div className={screen.screen}>
      <Head
        chip={feed.loaded && !feed.failed && <DayChip state={feed.state} live={feed.live} />}
        figure={t && (t.placed === 0
          ? <HeroFigure value="No orders yet" words={`today from its ${formatQty(t.agents)} portfolios`} />
          : <HeroFigure value={formatMoneyChange(t.dayPnl)} sign={Math.sign(t.dayPnl)} words={`today across ${formatQty(t.agents)} portfolios, after charges`} />)}
        figures={t && (
          <>
            <Figure label="Charges" note="already taken off">{formatMoney(t.charges)}</Figure>
            <Figure label="Orders filled" note="paper orders today">{formatQty(t.filled)} <small>of {formatQty(t.placed)}</small></Figure>
            <Figure label="Open positions" note="at 5x leverage">{formatQty(t.open)}</Figure>
          </>
        )}
      >
        <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
      </Head>
      {feed.failed && view !== 'desk' && view !== 'rules' && <ErrorState message="Could not load the AI Trader's events." onRetry={feed.retry} />}
      {view === 'desk' && (
        <Desk state={feed.state} loaded={feed.loaded && !feed.failed} live={feed.live} selected={selected} onSelect={setSelected}>
          {feed.failed && <ErrorState message="Could not load the AI Trader's events." onRetry={feed.retry} />}
          {!feed.failed && feed.error !== undefined && <p className={styles.behind} role="status">Not updated; trying again every 3 s.</p>}
        </Desk>
      )}
      {view === 'books' && <Books agents={agents} state={feed.state} board={board} />}
      {view === 'tickets' && <Tickets state={feed.state} selected={selected} onSelect={setSelected} />}
      {view === 'rules' && <LegendAgents />}
    </div>
  )
}

/** The desk's shape for someone who may not watch it live, with what Pro shows; the events are never asked for. */
function Outside({ children }: { children: ReactNode }) {
  return (
    <div className={screen.screen}>
      <Head />
      <div className={styles.outside}>
        <Desk state={NOTHING} loaded={false} live={false} onSelect={() => undefined} />
        {children}
      </div>
    </div>
  )
}

export function Senior() {
  const [params] = useSearchParams()
  const [today] = useState(() => istToday(Date.now()))
  const list = useRequest('agents', fetchAgents)
  if (list.failed) return <Outside><ErrorState message="Could not load the agents." onRetry={list.retry} /></Outside>
  if (!list.data) return <Outside><Skeleton rows={4} /></Outside>
  if (!list.data.editable && !list.data.public) {
    return (
      <Outside>
        <section aria-label="What Pro shows" className={screen.panel}>
          <ProLock
            what="Watch the AI Trader work live"
            holds={[
              'Every source and tool it uses, live as it works',
              'Every ticket with its reason, what it expects and what would prove it wrong',
              "The evidence log: what it asked and what came back",
              "The 8 portfolios' day after charges, and the trading principles behind each call",
            ]}
          />
        </section>
      </Outside>
    )
  }
  return <Live session={params.get('session') ?? today} agents={list.data.items} />
}
