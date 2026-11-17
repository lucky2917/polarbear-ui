// The owner's analytics: the counts, the funnel, every user with what each has done, and the payments. The
// engine answers PB_ADMIN_EMAILS alone and tells anyone else there is no such endpoint, so for them this page
// goes home and never shows it exists.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero } from '../components/Hero.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { ApiError } from '../data/api.ts'
import type { AdminAnalytics, AdminPayment, AdminUser, AdminUserDetail, AdminWindow } from '../data/contract.ts'
import { istDayStart } from '../data/live.ts'
import { fetchAnalytics, fetchAnalyticsUser } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { MISSING, formatDate, formatMoneyChange, formatQty, formatRupees, formatStamp } from '../format.ts'
import styles from './Analytics.module.css'

const REFRESH_MS = 60_000

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.heading}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, window, money }: { label: string; window: AdminWindow; money?: boolean }) {
  const show = money ? formatRupees : formatQty
  return (
    <div className={styles.stat}>
      <span className={styles.label}>{label}</span>
      <span className={styles.figure}>{show(window.today)}</span>
      <span className={styles.small}>today</span>
      <span className={styles.spans}>
        {show(window.week)} in 7 days · {show(window.month)} in 30 · {show(window.total)} ever
      </span>
    </div>
  )
}

function Numbers({ data }: { data: AdminAnalytics }) {
  return (
    <div className={styles.stats}>
      <Stat label="Sign-ups" window={data.signups} />
      <Stat label="Sign-ins" window={data.signIns} />
      <Stat label="Paper orders" window={data.paperOrders} />
      <Stat label="Trade checks" window={data.tradeChecks} />
      <Stat label="Revenue" window={data.revenuePaise} money />
      <div className={styles.stat}>
        <span className={styles.label}>Paying now</span>
        <span className={styles.figure}>{formatQty(data.paying)}</span>
        <span className={styles.small}>active subscriptions</span>
      </div>
    </div>
  )
}

function Funnel({ data }: { data: AdminAnalytics }) {
  const top = data.funnel[0]?.users ?? 0
  return (
    <ol className={styles.funnel}>
      {data.funnel.map((step) => {
        const share = top ? step.users / top : 0
        return (
          <li key={step.step} className={styles.step}>
            <span>{step.step}</span>
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${Math.max(share * 100, step.users ? 2 : 0)}%` }} />
            </span>
            <span className={styles.count}>
              {formatQty(step.users)} <span className={styles.small}>{Math.round(share * 100)}%</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function planWords(u: AdminUser): string {
  if (!u.plan) return 'Free'
  const plan = u.plan.replace('_', ' ')
  return u.planStatus === 'active' ? plan : `${plan} (${u.planStatus})`
}

function sign(n: number | undefined) {
  return n === undefined || n === 0 ? undefined : n > 0 ? 1 : -1
}

type UsersProps = { users: AdminUser[]; today: number; selected?: string; onSelect: (id: string) => void }

function Users({ users, today, selected, onSelect }: UsersProps) {
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase()
  const shown = words ? users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(words)) : users
  return (
    <>
      <input
        className={styles.search}
        type="search"
        placeholder="Search name or email"
        aria-label="Search users"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={`${table.wrap} ${styles.tableWrap}`}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>User</th>
              <th>Joined</th>
              <th>Last sign-in</th>
              <th>Plan</th>
              <th className={table.num}>Orders</th>
              <th className={table.num}>Trades</th>
              <th className={table.num}>Paper P&amp;L</th>
              <th className={table.num}>Trade checks</th>
              <th className={table.num}>Credits used</th>
              <th className={table.num}>Paid</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id} className={u.id === selected ? styles.picked : styles.row} onClick={() => onSelect(u.id)}>
                <td>
                  <button type="button" className={styles.who}>
                    <span>{u.name}</span>
                    <span className={styles.small}>{u.email}</span>
                  </button>
                  {u.team && <Chip tone="muted">Team</Chip>}
                </td>
                <td>{formatDate(u.joinedT)}</td>
                <td>{u.lastSignInT === undefined ? MISSING : formatStamp(u.lastSignInT, today)}</td>
                <td>{u.plan ? <Chip tone="aurora">{planWords(u)}</Chip> : planWords(u)}</td>
                <td className={table.num}>{formatQty(u.paperOrders)}</td>
                <td className={table.num}>{formatQty(u.paperTrades)}</td>
                <td className={table.num} data-sign={sign(u.paperPnl)}>
                  {u.paperPnl === undefined ? MISSING : formatMoneyChange(u.paperPnl)}
                </td>
                <td className={table.num}>{formatQty(u.tradeChecks)}</td>
                <td className={table.num}>{formatQty(u.creditsUsed)}</td>
                <td className={table.num}>{u.paidPaise ? formatRupees(u.paidPaise) : MISSING}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className={styles.empty}>No user matches.</p>}
      </div>
    </>
  )
}

function Payments({ payments, withEmail = true }: { payments: AdminPayment[]; withEmail?: boolean }) {
  if (payments.length === 0) return <p className={styles.empty}>No checkouts yet.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            {withEmail && <th>Who</th>}
            <th>Item</th>
            <th className={table.num}>Amount</th>
            <th>Started</th>
            <th>Paid</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((p) => (
            <tr key={`${p.email}-${p.createdT}`}>
              {withEmail && <td>{p.email}</td>}
              <td>{p.item}</td>
              <td className={table.num}>{formatRupees(p.amountPaise)}</td>
              <td>{formatDate(p.createdT)}</td>
              <td>{p.paidT === undefined ? <Chip tone="warn">Not paid</Chip> : formatDate(p.paidT)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.part} aria-label={title}>
      <h3 className={styles.label}>{title}</h3>
      {children}
    </section>
  )
}

function Orders({ detail, today }: { detail: AdminUserDetail; today: number }) {
  if (detail.orders.length === 0) return <p className={styles.empty}>No paper orders.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>When</th>
            <th>Symbol</th>
            <th>Side</th>
            <th>Product</th>
            <th className={table.num}>Filled</th>
            <th className={table.num}>Avg price</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {detail.orders.map((o) => (
            <tr key={`${o.createdT}-${o.symbol}-${o.side}-${o.qty}`}>
              <td>{formatStamp(o.createdT, today)}</td>
              <td>{o.symbol}</td>
              <td>{o.side}</td>
              <td>{o.product}</td>
              <td className={table.num}>
                {formatQty(o.filledQty)} of {formatQty(o.qty)}
              </td>
              <td className={table.num}>{o.avgFillPrice === undefined ? MISSING : formatRupees(o.avgFillPrice)}</td>
              <td>{o.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Detail({ detail, today }: { detail: AdminUserDetail; today: number }) {
  const { user } = detail
  return (
    <div className={styles.detail}>
      <p className={styles.line}>
        Joined {formatDate(user.joinedT)}
        {user.phoneVerified ? ' · phone verified' : ' · phone not verified'}
        {user.planEndsT === undefined ? '' : ` · plan ends ${formatDate(user.planEndsT)}`}
      </p>
      <div className={styles.parts}>
        <Part title="Paper accounts">
          {detail.accounts.map((a) => (
            <p key={`${a.name}-${a.createdT}`} className={styles.line}>
              {a.name} ({a.profile}): started {formatRupees(a.startingCapital)}
              {a.equity === undefined ? ', no close yet' : `, ${formatRupees(a.equity)} at the last close`}
            </p>
          ))}
        </Part>
        <Part title="Credits by product">
          {detail.uses.length === 0 ? (
            <p className={styles.empty}>No credits spent.</p>
          ) : (
            detail.uses.map((u) => (
              <p key={u.what} className={styles.line}>
                {u.what}: {formatQty(u.count)} times, {formatQty(u.credits)} credits
              </p>
            ))
          )}
        </Part>
        <Part title="Trade checks">
          {detail.tradeChecks.length === 0 ? (
            <p className={styles.empty}>None yet.</p>
          ) : (
            <p className={styles.line}>{detail.tradeChecks.map((t) => formatStamp(t, today)).join(' · ')}</p>
          )}
        </Part>
      </div>
      <Part title="Latest paper orders">
        <Orders detail={detail} today={today} />
      </Part>
      <Part title="Payments">
        <Payments payments={detail.payments} withEmail={false} />
      </Part>
    </div>
  )
}

function Person({ id, today, onClose }: { id: string; today: number; onClose: () => void }) {
  const detail = useRequest(id, () => fetchAnalyticsUser(id))
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [id])
  const title = detail.data ? `${detail.data.user.name} · ${detail.data.user.email}` : 'User'
  const close = (
    <Button variant="ghost" onClick={onClose}>
      Close
    </Button>
  )
  return (
    <div ref={top} className={styles.anchor}>
      <Section title={title} aside={close}>
        {detail.failed ? (
          <ErrorState message="Could not load this user." onRetry={detail.retry} />
        ) : detail.data ? (
          <Detail detail={detail.data} today={today} />
        ) : (
          <Skeleton rows={6} />
        )}
      </Section>
    </div>
  )
}

export function Analytics() {
  const overview = useRequest('analytics', fetchAnalytics, REFRESH_MS)
  const [params, setParams] = useSearchParams()
  const selected = params.get('user') ?? undefined
  if (overview.error instanceof ApiError && overview.error.status === 404) return <Navigate to="/" replace />
  const data = overview.data
  const today = data ? istDayStart(data.t) : 0
  const select = (id: string | undefined) => setParams(id ? { user: id } : {}, { replace: true })
  return (
    <div className={styles.page}>
      <Hero
        label="Analytics"
        kicker={<Chip tone="aurora">Admin</Chip>}
        title="Analytics"
        lede="Every PolarBear user, what each has done, and the money. Team accounts are listed but left out of the counts."
      >
        {data && <p className={styles.small}>Updated {formatStamp(data.t, today)}, every minute.</p>}
      </Hero>
      <div className={styles.work}>
        {overview.failed ? (
          <ErrorState message="Could not load the analytics." onRetry={overview.retry} />
        ) : !data ? (
          <Skeleton rows={8} />
        ) : (
          <>
            <Section title="Numbers">
              <Numbers data={data} />
            </Section>
            <Section title="Funnel">
              <Funnel data={data} />
            </Section>
            {selected && <Person id={selected} today={today} onClose={() => select(undefined)} />}
            <Section title={`Users (${formatQty(data.users.length)})`}>
              <Users users={data.users} today={today} selected={selected} onSelect={select} />
            </Section>
            <Section title="Payments">
              <Payments payments={data.payments} />
            </Section>
          </>
        )}
      </div>
    </div>
  )
}
