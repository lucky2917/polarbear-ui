// One agent's day (UI-SPEC 7.13, D-130): the session in figures, then its orders and the rest in tabs. Every figure is the
// engine's (D-24).

import { Search } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { ErrorState } from '../components/ErrorState.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { AgentAccount, AgentDay, AgentOrder, AgentPosition } from '../data/contract.ts'
import { useIstDay } from '../data/live.ts'
import { fetchAgentDay, fetchTrades } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { show, sign } from '../overview/parts.tsx'
import type { SideFilter } from '../overview/rows.ts'
import { sectorName } from '../predictions/describe.ts'
import { Loaded } from '../trading/Paged.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import { JOURNAL_MS } from './AgentTable.tsx'
import { dayFailure, istClock, refusal, sizeLabel } from './describe.ts'
import styles from './AgentDay.module.css'

const ORDER_COLUMNS = 11
const FILLS_MS = 15_000
const SIDES: { value: SideFilter; label: string }[] = [{ value: 'all', label: 'Long and short' }, { value: 'long', label: 'Long only' }, { value: 'short', label: 'Short only' }]

function Fact({ label, value, valueSign }: { label: string; value: ReactNode; valueSign?: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-sign={valueSign}>{value}</dd>
    </div>
  )
}

/** The session at a glance: what it made, what it traded with, and anything that stopped or delayed it. */
function Session({ name, day: d }: { name: string; day: AgentDay }) {
  return (
    <section className={`${screen.panel} ${styles.session}`} aria-label="Session">
      <header>
        <h2>{name}</h2>
        <span>{sessionWeekday(d.session)} {formatSession(d.session)}</span>
      </header>
      {d.skipped === undefined && (
        <dl className={styles.facts}>
          <Fact label="Day P&L" value={show(d.close?.dayPnl, formatMoneyChange)} valueSign={sign(d.close?.dayPnl)} />
          <Fact label="Charges" value={show(d.close?.chargesToday, formatMoney)} />
          <Fact label="Closing equity" value={show(d.close?.equity, formatMoney)} />
          <Fact label="Equity when sized" value={show(d.equity, formatMoney)} />
          <Fact label="Capital used" value={show(d.capital, formatMoney)} />
          <Fact label="Size" value={show(d.size, sizeLabel)} />
        </dl>
      )}
      {d.lossStop && (
        <p className={styles.stopped} role="group" aria-label="Daily loss limit">
          Stopped by the daily loss limit at {istClock(d.lossStop.at)}, at <b data-sign={Math.sign(d.lossStop.dayPnl)}>{formatMoneyChange(d.lossStop.dayPnl)}</b>.
          Closed: {d.lossStop.closed.length > 0 ? d.lossStop.closed.join(', ') : MISSING}
        </p>
      )}
      {d.skipped !== undefined && (
        <div className={styles.skipped} role="group" aria-label="Skipped">
          <p>The agent did not trade this session</p>
          <p>{d.skipped}</p>
        </div>
      )}
      {d.skipped === undefined && <p className={styles.line}>Opening gap check: {d.gapCheck ?? MISSING}</p>}
      {d.late !== undefined && <p className={styles.line}>Late: {d.late}</p>}
    </section>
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

function Orders({ orders }: { orders: AgentOrder[] }) {
  const [query, setQuery] = useState('')
  const [side, setSide] = useState<SideFilter>('all')
  const shown = orders.filter((o) => o.symbol.toLowerCase().includes(query.trim().toLowerCase()) && (side === 'all' || (o.side === 'buy') === (side === 'long')))
  return (
    <>
      <div className={screen.tools}>
        <label className={screen.search}>
          <Search size={15} strokeWidth={1.5} aria-hidden="true" />
          <input type="search" aria-label="Find an order" placeholder="Find a stock" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select aria-label="Side" className={screen.select} value={side} onChange={(e) => setSide(e.target.value as SideFilter)}>
          {SIDES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {shown.length < orders.length && <span className={screen.count}>{formatQty(shown.length)} of {formatQty(orders.length)}</span>}
      </div>
      <div className={screen.body}>
        {shown.length === 0 ? <p className={screen.none}>Nothing matches these filters.</p> : (
          <table className={`${table.table} ${screen.table} ${styles.plain}`} aria-label="Orders">
            <thead>
              <tr>
                <th className={table.num} data-hide="phone">Rank</th>
                <th>Symbol</th>
                <th>Side</th>
                <th className={table.num}>Qty</th>
                <th className={table.num} data-hide="phone"><abbr title="The price the order was sized at">Price</abbr></th>
                <th data-hide="wide">Sector</th>
                <th className={table.num} data-hide="small"><abbr title="The Morning Edge's calibrated chance to beat the 500 today">Probability</abbr></th>
                <th className={table.num} data-hide="wide"><abbr title="Share of its side's money">Weight</abbr></th>
                <th>Status</th>
                <th className={table.num}>Net P&amp;L</th>
                <th className={table.num} data-hide="narrow">Charges</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <Fragment key={`${o.symbol}|${o.side}|${o.rank}`}>
                  <tr>
                    <td className={table.num} data-hide="phone">{o.rank}</td>
                    <td className={styles.symbol}>{o.symbol}</td>
                    <td>{o.side === 'buy' ? 'Buy' : 'Sell'}</td>
                    <td className={table.num}>{formatQty(o.qty)}</td>
                    <td className={table.num} data-hide="phone">{formatPrice(o.price)}</td>
                    <td data-hide="wide">{sectorName(o.sector)}</td>
                    <td className={table.num} data-hide="small">{formatShare(o.chance)}</td>
                    <td className={table.num} data-hide="wide">{formatShare(o.weight)}</td>
                    <td>{o.status ?? MISSING}</td>
                    <td className={table.num} data-sign={sign(o.outcome?.net)}>{show(o.outcome?.net, formatMoneyChange)}</td>
                    <td className={table.num} data-hide="narrow">{show(o.outcome?.charges, formatMoney)}</td>
                  </tr>
                  {o.error !== undefined && <RefusedRow error={o.error} />}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

function OpenPositions({ held }: { held: AgentPosition[] }) {
  if (held.length === 0) return <p className={screen.none}>No open positions.</p>
  return (
    <table className={`${table.table} ${screen.table} ${styles.plain}`} aria-label="Open positions">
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
            <td className={table.num}>{formatQty(p.qty)}</td>
            <td className={table.num}>{formatPrice(p.avgPrice)}</td>
            <td className={table.num}>{formatPrice(p.ltp)}</td>
            <td className={table.num} data-sign={Math.sign(p.pnl)}>{formatMoneyChange(p.pnl)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The account's fills today; the engine lets only the owner read an agent's account. */
function Fills({ accountId }: { accountId: string }) {
  const day = useIstDay()
  const fills = useRequest(`agent-fills|${accountId}|${day}`, () => fetchTrades({ account: accountId, from: day }), FILLS_MS)
  return (
    <Loaded request={fills} failed="Could not load the executed trades.">
      {({ items, next }) =>
        items.length === 0 ? (
          <p className={screen.none}>No executed trades yet today.</p>
        ) : (
          <>
            <TradesTable trades={items} today={day} />
            {next !== null && <p className={styles.caption}>The newest {items.length} executed trades.</p>}
          </>
        )
      }
    </Loaded>
  )
}

type Tab = 'orders' | 'open' | 'fills' | 'left' | 'note'

type Props = {
  agent: string
  name: string
  /** The session to open; none while the agent has not run. */
  session?: string
  today: string
  live?: AgentAccount
  owner: boolean
}

export function AgentDayView({ agent, name, session, today, live, owner }: Props) {
  const [chosen, setTab] = useState<Tab>()
  // Today's journal is read again as the agents write it, so its orders arrive while the page is open.
  const request = useRequest(session === undefined ? undefined : `${agent}|${session}`, () => fetchAgentDay(agent, session ?? ''), session === today ? JOURNAL_MS : undefined)
  const d = session === undefined ? undefined : request.data
  const orders = d?.orders ?? []
  const left = Object.entries(d?.leftOut ?? {})
  const tabs: { value: Tab; label: string; count?: number }[] = [
    ...(orders.length > 0 ? [{ value: 'orders' as const, label: 'Orders', count: orders.length }] : []),
    ...(live ? [{ value: 'open' as const, label: 'Open now', count: live.positions.length }] : []),
    ...(live && owner ? [{ value: 'fills' as const, label: 'Executed today' }] : []),
    ...(left.length > 0 ? [{ value: 'left' as const, label: 'Not traded', count: left.length }] : []),
    ...(d?.brainNote === undefined ? [] : [{ value: 'note' as const, label: 'AI note' }]),
  ]
  const tab = tabs.find((t) => t.value === chosen)?.value ?? tabs[0]?.value
  return (
    <div className={screen.detail}>
      {session === undefined ? (
        <section className={`${screen.panel} ${styles.session}`} aria-label="Session">
          <header><h2>{name}</h2></header>
          <p className={styles.line}>Its first session shows here once it has run.</p>
        </section>
      ) : request.failed ? (
        <div className={screen.panel}><ErrorState message={dayFailure(request.error)} onRetry={request.retry} /></div>
      ) : !d ? (
        <div className={screen.panel}><Skeleton rows={4} /></div>
      ) : (
        <Session name={name} day={d} />
      )}
      {tab !== undefined && (
        <section className={`${screen.panel} ${styles.trades}`} aria-label="The agent's trades">
          <div className={screen.panelHead}><Tabs label="The agent's trades" tabs={tabs} value={tab} onChange={setTab} /></div>
          {tab === 'orders' ? (
            <Orders key={`${agent}|${session}`} orders={orders} />
          ) : (
            <div className={`${screen.body} ${styles.body}`}>
              {tab === 'open' && live && <OpenPositions held={live.positions} />}
              {tab === 'fills' && live && <Fills accountId={live.accountId} />}
              {tab === 'left' && (
                <ul className={styles.left} aria-label="Not traded">
                  {left.map(([symbol, reason]) => <li key={symbol}><span className={styles.symbol}>{symbol}</span><span>{reason}</span></li>)}
                </ul>
              )}
              {tab === 'note' && (
                <div className={styles.note}>
                  <p>{d?.brainNote}</p>
                  <p className={styles.caption}>Advisory only: the note cannot change the agent's plan.</p>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
