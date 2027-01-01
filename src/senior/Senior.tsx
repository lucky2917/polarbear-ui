// D-118: the AI Trader's page. It trades its own paper book on 8 budget slots, and the page shows the desk at work
// from the events core writes: the live map first, then the plan, the tickets, the product receipts, the slots and the
// trading principles, each as core wrote it. Moves are in percent; no exchange price is shown (design 4.12).

import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AgentCards } from '../agent/AgentCards.tsx'
import { boardOf } from '../agent/board.tsx'
import { isSenior, wholeRupees } from '../agent/describe.ts'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { AgentConfig } from '../data/contract.ts'
import { fetchAgentAccounts, fetchAgents } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatQty, formatShare, formatTime, MISSING, plainReport } from '../format.ts'
import { istToday } from '../predictions/describe.ts'
import { ArchitectureMap } from './ArchitectureMap.tsx'
import { LegendAgents } from './LegendAgents.tsx'
import { NODES, seniorState, type NodeId, type ReceiptView, type SeniorState, type TicketView } from './model.ts'
import { useSenior, type SeniorFeed } from './useSenior.ts'
import styles from './Senior.module.css'

const COMPLIANCE = "PolarBear's AI, paper trading. Not investment advice."
const BOARD_MS = 15_000
const ACTIVITY_MAX = 8
const RECEIPTS_MAX = 50
const LEDE =
  "PolarBear's AI Trader manages 8 paper portfolios at 5x leverage. It reads the market, asks PolarBear's research tools, logs the evidence, and writes a ticket for every trade, scored after the close."
const NOTHING = seniorState([])
const LABEL = new Map<string, string>(NODES.map((n) => [n.id, n.label]))
const label = (id: NodeId) => LABEL.get(id) ?? id

/** The product a receipt came from, named as on the map. */
const productOf = (r: ReceiptView) => r.nodes.filter((id) => id.startsWith('p_')).map(label)[0] ?? r.product ?? 'Product'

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

function SeniorHero({ chip }: { chip?: ReactNode }) {
  return (
    <Hero
      label="AI Trader"
      kicker={<><Chip tone="warn">Paper trading</Chip>{chip}</>}
      title="AI Trader"
      lede={LEDE}
    >
      <p className={styles.compliance}>{COMPLIANCE}</p>
    </Hero>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.panel} aria-label={title}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {children}
    </section>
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
    <section className={styles.panel} aria-label="The AI Trader at work">
      <div className={styles.deskHead}>
        <h2 className={styles.panelTitle}>How it is working</h2>
        {last && <p className={styles.status} data-live={live || undefined}>{live ? 'Live' : 'Recorded'}<span>last flow {formatTime(last.t)}</span></p>}
      </div>
      <div className={styles.map}>
        <ArchitectureMap nodes={state.nodes} flows={state.flows} loaded={loaded} selected={selected} onSelect={(id) => onSelect(selected === id ? undefined : id)} />
      </div>
      {children}
      {loaded && state.flows.length === 0 && (
        <p className={styles.empty}>
          {live ? 'The AI Trader starts at 08:40 on trading days; its activity shows here as it works.' : 'The AI Trader wrote nothing for this session.'}
        </p>
      )}
      {state.flows.length > 0 && (
        <>
          <div className={styles.filter}>
            {selected === undefined ? (
              <p>Choose a part of the map to see only what passed through it.</p>
            ) : (
              <>
                <p>Showing what passed through <strong>{label(selected)}</strong>.</p>
                <Button variant="ghost" size={28} onClick={() => onSelect(undefined)}>Show all</Button>
              </>
            )}
          </div>
          <section aria-label="Activity" className={styles.activity}>
            <ol>
              {shown.map((f, i) => (
                <li key={`${f.t}-${i}`} data-failed={f.failed || undefined}>
                  <time>{formatTime(f.t)}</time>
                  <span className={styles.route}>{label(f.from)} → {label(f.to)}</span>
                  <span className={styles.said}>{f.label}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </section>
  )
}

function Plan({ plan }: { plan: SeniorState['plan'] }) {
  const plain = plan.multiplier === null && plan.vetoes.length === 0 && plan.sleeve.length === 0
  return (
    <Panel title="The plan">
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
    </Panel>
  )
}

function Why({ why, receipts }: { why: TicketView['why']; receipts: ReadonlyMap<string, ReceiptView> }) {
  if (why.length === 0) return <>{MISSING}</>
  return (
    <ul className={styles.why}>
      {why.map((reason, i) => {
        const receipt = reason.receipt === undefined ? undefined : receipts.get(reason.receipt)
        return <li key={`${i}-${reason.text}`}>{receipt ? <a href={`#receipt-${receipt.id}`}>{productOf(receipt)} evidence</a> : reason.text}</li>
      })}
    </ul>
  )
}

type TicketProps = { ticket: TicketView; receipts: ReadonlyMap<string, ReceiptView>; slotName: (agent?: string) => string }

function Ticket({ ticket: t, receipts, slotName }: TicketProps) {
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
        <div><dt>Why</dt><dd><Why why={t.why} receipts={receipts} /></dd></div>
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

type TicketsProps = { tickets: TicketView[]; receipts: ReceiptView[]; slots: SeniorState['slots']; empty: string }

function Tickets({ tickets, receipts, slots, empty }: TicketsProps) {
  const byId = new Map(receipts.map((r) => [r.id, r]))
  const names = new Map(slots.map((s) => [s.agent, s.label]))
  const slotName = (agent?: string) => (agent && names.get(agent)) ?? 'its portfolio'
  return (
    <Panel title="Trade tickets">
      {tickets.length === 0 ? <p className={styles.empty}>{empty}</p> : (
        <div className={styles.tickets}>
          {tickets.map((t) => <Ticket key={t.id} ticket={t} receipts={byId} slotName={slotName} />)}
        </div>
      )}
    </Panel>
  )
}

function Receipts({ receipts, empty }: { receipts: ReceiptView[]; empty: string }) {
  const shown = receipts.slice(0, RECEIPTS_MAX)
  return (
    <Panel title="Evidence log">
      {receipts.length > RECEIPTS_MAX && <p className={styles.caption}>Showing the latest {RECEIPTS_MAX} of {formatQty(receipts.length)}.</p>}
      {receipts.length === 0 ? <p className={styles.empty}>{empty}</p> : (
        <div className={table.wrap}>
          <table className={`${table.table} ${styles.receipts}`} aria-label="Evidence">
            <thead>
              <tr>
                <th className={table.num}>Time</th>
                <th>Product</th>
                <th>Asked</th>
                <th>Answer</th>
                <th className={table.num}>Took</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} id={`receipt-${r.id}`}>
                  <td className={table.num}>{formatTime(r.t)}</td>
                  <td>{productOf(r)}</td>
                  <td className={styles.text}>{r.input ?? MISSING}</td>
                  <td className={styles.text}>{r.output ?? MISSING}</td>
                  <td className={table.num}>{r.ms === undefined ? MISSING : took(r.ms)}</td>
                  <td>{r.ok === undefined ? 'Waiting' : <Chip tone={r.ok ? 'up' : 'down'}>{r.ok ? 'OK' : 'Failed'}</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function Wisdom({ lines }: { lines: SeniorState['wisdom'] }) {
  return (
    <Panel title="Trading principles">
      {lines.length === 0 ? <p className={styles.empty}>The trading principles arrives with the day's plan at 08:40.</p> : (
        <>
          <p className={styles.caption}>What our own tests say worked. A trade against a principle needs a rule override on its ticket, and is scored as one.</p>
          <ol className={styles.wisdom}>
            {lines.map((w) => (
              <li key={w.id}><span>{plainReport(w.text)}</span>{w.evidence && <span className={styles.evidence}>{w.evidence}</span>}</li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  )
}

/** The day's feeds, each narrowed to what passed through the part of the desk chosen on the map. */
function Day({ feed, selected }: { feed: SeniorFeed; selected?: NodeId }) {
  const { state } = feed
  const passed = (item: { nodes: NodeId[] }) => selected === undefined || item.nodes.includes(selected)
  const none = (what: string) => (selected === undefined ? `No ${what} yet.` : `No ${what} passed through ${label(selected)}.`)
  return (
    <>
      <Plan plan={state.plan} />
      <Tickets tickets={state.tickets.filter(passed)} receipts={state.receipts} slots={state.slots} empty={none('tickets')} />
      <Receipts receipts={state.receipts.filter(passed)} empty={none('evidence')} />
    </>
  )
}

/** The page for whoever may watch the agents live: the owner, Pro, or everyone while they are public (D-63). */
function Live({ session, agents }: { session: string; agents: AgentConfig[] }) {
  const feed = useSenior(session)
  const board = boardOf(useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS).data)
  const [selected, setSelected] = useState<NodeId>()
  return (
    <div className={styles.page}>
      <SeniorHero chip={feed.loaded && !feed.failed && <DayChip state={feed.state} live={feed.live} />} />
      <div className={styles.work}>
        <AgentCards title="Portfolios" agents={agents.filter((a) => isSenior(a.id))} board={board} />
        <Desk state={feed.state} loaded={feed.loaded && !feed.failed} live={feed.live} selected={selected} onSelect={setSelected}>
          {feed.failed && <ErrorState message="Could not load the AI Trader's events." onRetry={feed.retry} />}
          {!feed.failed && feed.error !== undefined && <p className={styles.behind} role="status">Not updated; trying again every 3 s.</p>}
        </Desk>
        <Day feed={feed} selected={selected} />
        <Wisdom lines={feed.state.wisdom} />
        <LegendAgents />
      </div>
    </div>
  )
}

/** The desk's shape for someone who may not watch it live, with what Pro shows; the events are never asked for. */
function Outside({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <SeniorHero />
      <div className={styles.work}>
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
        <section aria-label="What Pro shows" className={styles.panel}>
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
