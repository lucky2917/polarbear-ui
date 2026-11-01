// UI-SPEC 7.13 Agent: polarbear-core's trading agent journals every session it runs on its paper
// account. The page shows each day as the engine serves it and computes nothing (D-24).

import { Fragment, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { AgentDay, AgentDaySummary, AgentOrder } from '../data/contract.ts'
import { fetchAgentDay, fetchAgentDays } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { sectorName } from '../predictions/describe.ts'
import { dayFailure, istClock, sizeLabel } from './describe.ts'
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

function SessionList({ days, selected }: { days: AgentDaySummary[]; selected?: string }) {
  if (days.length === 0) return <p className={table.empty}>The agent has not run a session yet.</p>
  return (
    <ol className={styles.sessionList}>
      {days.map((d) => (
        <li key={d.session}>
          <Link to={`/agent?session=${d.session}`} className={styles.session} aria-current={d.session === selected ? 'true' : undefined}>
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

function SelectedDay({ session }: { session: string }) {
  const day = useRequest(session, () => fetchAgentDay(session))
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

export function Agent() {
  const [params] = useSearchParams()
  const days = useRequest('agent-days', fetchAgentDays)
  const session = params.get('session') ?? days.data?.items[0]?.session
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Agent</h1>
        <span className={styles.subtitle}>
          It trades the Morning Edge long-short basket on its paper account under fixed risk rules, and every trade carries
          its reason.
        </span>
      </header>
      <div className={styles.layout}>
        <nav className={styles.sessions} aria-label="Sessions">
          {days.failed ? (
            <ErrorState message="Could not load the agent's journal." onRetry={days.retry} />
          ) : days.data ? (
            <SessionList days={days.data.items} selected={session} />
          ) : (
            <Skeleton rows={6} />
          )}
        </nav>
        <div className={styles.day}>{session !== undefined && <SelectedDay session={session} />}</div>
      </div>
    </div>
  )
}
