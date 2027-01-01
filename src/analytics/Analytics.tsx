// The owner's analytics: the counts, the funnel, every user with what each has done, and the payments, and a
// user's plan and credits to give. The engine answers PB_ADMIN_EMAILS alone and tells anyone else there is no
// such endpoint, so for them this page goes home and never shows it exists.

import { Search } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { AdminAnalytics, AdminPayment, AdminUser, AdminUserDetail, AdminWindow } from '../data/contract.ts'
import { istDayStart } from '../data/live.ts'
import { addUserCredits, fetchAnalytics, fetchAnalyticsUser, setUserPlan } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { MISSING, formatDate, formatMoneyChange, formatQty, formatRupees, formatStamp } from '../format.ts'
import side from '../overview/SidePanel.module.css'
import styles from './Analytics.module.css'

const REFRESH_MS = 60_000

const ROWS = `${table.table} ${screen.table}`

const WINDOWS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
  { value: 'total', label: 'All time' },
] as const
type Span = keyof AdminWindow
const SPAN_WORDS: Record<Span, string> = { today: 'revenue today', week: 'revenue in 7 days', month: 'revenue in 30 days', total: 'revenue since the start' }

function Head({ data, today }: { data?: AdminAnalytics; today: number }) {
  const [span, setSpan] = useState<Span>('week')
  const count = (label: string, w: AdminWindow) => (
    <Figure label={label} note={span === 'total' ? `${formatQty(w.month)} in 30 days` : `${formatQty(w.total)} in all`}>{formatQty(w[span])}</Figure>
  )
  return (
    <Hero
      label="Analytics"
      kicker={<Chip tone="aurora">Admin</Chip>}
      title="Analytics"
      figure={<HeroFigure value={data ? formatRupees(data.revenuePaise[span]) : MISSING} words={SPAN_WORDS[span]} />}
      figures={
        data && (
          <>
            <Figure label="Paying now" note="active subscriptions">{formatQty(data.paying)}</Figure>
            {count('Sign-ups', data.signups)}
            {count('Sign-ins', data.signIns)}
            {count('Paper orders', data.paperOrders)}
            {count('Trade reviews', data.tradeChecks)}
          </>
        )
      }
      aside={<Segmented label="Period" options={WINDOWS} value={span} onChange={setSpan} />}
      lede={data && `Updated ${formatStamp(data.t, today)}, every minute. Team accounts are listed but left out of the counts.`}
    />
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
  const plan = `${u.plan.replace('_', ' ')}${u.planGift ? ', gift' : ''}`
  return u.planStatus === 'active' ? plan : `${plan} (${u.planStatus})`
}

function sign(n: number | undefined) {
  return n === undefined || n === 0 ? undefined : n > 0 ? 1 : -1
}

const SHOW = {
  all: { label: 'Everyone', keep: () => true },
  paying: { label: 'Paying', keep: (u: AdminUser) => u.plan !== undefined && u.planStatus === 'active' && !u.planGift },
  gift: { label: 'Pro as a gift', keep: (u: AdminUser) => u.planGift && u.planStatus === 'active' },
  free: { label: 'Free', keep: (u: AdminUser) => u.plan === undefined || u.planStatus !== 'active' },
  traded: { label: 'Has traded', keep: (u: AdminUser) => u.paperTrades > 0 },
}
const SORT = {
  joined: { label: 'Newest first', by: (u: AdminUser) => u.joinedT },
  seen: { label: 'Last sign-in', by: (u: AdminUser) => u.lastSignInT ?? -Infinity },
  orders: { label: 'Most orders', by: (u: AdminUser) => u.paperOrders },
  pnl: { label: 'Best paper P&L', by: (u: AdminUser) => u.paperPnl ?? -Infinity },
  paid: { label: 'Most paid', by: (u: AdminUser) => u.paidPaise },
}

type UsersProps = { users: AdminUser[]; today: number; selected?: string; onSelect: (id: string) => void }

function Users({ users, today, selected, onSelect }: UsersProps) {
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<keyof typeof SHOW>('all')
  const [sort, setSort] = useState<keyof typeof SORT>('joined')
  const words = query.trim().toLowerCase()
  const shown = users
    .filter((u) => SHOW[show].keep(u) && `${u.name} ${u.email}`.toLowerCase().includes(words))
    .sort((a, b) => SORT[sort].by(b) - SORT[sort].by(a) || b.joinedT - a.joinedT)
  return (
    <>
      <div className={screen.tools}>
        <label className={screen.search}>
          <Search size={15} strokeWidth={1.5} aria-hidden="true" />
          <input type="search" placeholder="Name or email" aria-label="Search users" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className={screen.select} aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as keyof typeof SHOW)}>
          {Object.entries(SHOW).map(([value, o]) => <option key={value} value={value}>{o.label}</option>)}
        </select>
        <select className={screen.select} aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORT)}>
          {Object.entries(SORT).map(([value, o]) => <option key={value} value={value}>{o.label}</option>)}
        </select>
        <span className={screen.count}>{shown.length} of {users.length}</span>
      </div>
      <div className={screen.body}>
        <table className={`${ROWS} ${screen.two}`}>
          <thead>
            <tr>
              <th>User</th>
              <th data-hide="small">Last sign-in</th>
              <th>Plan</th>
              <th data-hide="phone" className={table.num}>Credits</th>
              <th data-hide="narrow" className={table.num}>Orders</th>
              <th className={table.num}>Paper P&amp;L</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => (
              <tr key={u.id} aria-selected={u.id === selected} onClick={() => onSelect(u.id)}>
                <td className={styles.who}>
                  <button type="button" className={screen.pick}>{u.name}</button>
                  <small>{u.team ? 'Team, ' : ''}{u.email}</small>
                </td>
                <td data-hide="small">{u.lastSignInT === undefined ? MISSING : formatStamp(u.lastSignInT, today)}</td>
                <td>{u.plan && u.planStatus === 'active' ? <Chip tone="aurora">{planWords(u)}</Chip> : planWords(u)}</td>
                <td data-hide="phone" className={table.num}>{formatQty(u.balance)}</td>
                <td data-hide="narrow" className={table.num}>{formatQty(u.paperOrders)}</td>
                <td className={table.num} data-sign={sign(u.paperPnl)}>
                  {u.paperPnl === undefined ? MISSING : formatMoneyChange(u.paperPnl)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className={screen.none}>No user matches.</p>}
      </div>
    </>
  )
}

function Payments({ payments, withEmail = true }: { payments: AdminPayment[]; withEmail?: boolean }) {
  if (payments.length === 0) return <p className={screen.none}>No checkouts yet.</p>
  return (
    <table className={`${ROWS} ${screen.plain}`}>
      <thead>
        <tr>
          {withEmail && <th>Who</th>}
          <th>Item</th>
          <th className={table.num}>Amount</th>
          <th data-hide="small">Started</th>
          <th>Paid</th>
        </tr>
      </thead>
      <tbody>
        {payments.map((p) => (
          <tr key={`${p.email}-${p.createdT}`}>
            {withEmail && <td className={styles.who}>{p.email}</td>}
            <td>{p.item}</td>
            <td className={table.num}>{formatRupees(p.amountPaise)}</td>
            <td data-hide="small">{formatDate(p.createdT)}</td>
            <td>{p.paidT === undefined ? <Chip tone="warn">Not paid</Chip> : formatDate(p.paidT)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function Orders({ detail, today }: { detail: AdminUserDetail; today: number }) {
  if (detail.orders.length === 0) return <p className={screen.none}>No paper orders.</p>
  return (
    <table className={`${ROWS} ${screen.plain}`}>
      <thead>
        <tr>
          <th>When</th>
          <th>Symbol</th>
          <th>Side</th>
          <th data-hide="small">Product</th>
          <th className={table.num}>Filled</th>
          <th className={table.num}>Avg price</th>
          <th data-hide="phone">Status</th>
        </tr>
      </thead>
      <tbody>
        {detail.orders.map((o) => (
          <tr key={`${o.createdT}-${o.symbol}-${o.side}-${o.qty}`}>
            <td>{formatStamp(o.createdT, today)}</td>
            <td>{o.symbol}</td>
            <td>{o.side}</td>
            <td data-hide="small">{o.product}</td>
            <td className={table.num}>
              {formatQty(o.filledQty)} of {formatQty(o.qty)}
            </td>
            <td className={table.num}>{o.avgFillPrice === undefined ? MISSING : formatRupees(o.avgFillPrice)}</td>
            <td data-hide="phone">{o.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const GIFT_DAYS = 30
const GIFT_CREDITS = 100

/** The admin's hand on one user: Pro free for some days, the end of such a gift, and credits that never end. */
function Manage({ user, onChanged }: { user: AdminUser; onChanged: (next: AdminUserDetail) => void }) {
  const [days, setDays] = useState<number | undefined>(GIFT_DAYS)
  const [credits, setCredits] = useState<number | undefined>(GIFT_CREDITS)
  const [busy, setBusy] = useState(false)
  async function act(run: () => Promise<AdminUserDetail>, done: string) {
    setBusy(true)
    try {
      onChanged(await run())
      toast(done)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'That did not go through; try again.', 'error')
    } finally {
      setBusy(false)
    }
  }
  const giftOn = user.planGift && user.planStatus === 'active'
  return (
    <section className={styles.manage} aria-label="Manage">
      <p className={styles.line}>
        {planWords(user)}
        {user.planEndsT === undefined ? '' : `, ends ${formatDate(user.planEndsT)}`} · {formatQty(user.balance)} credits
      </p>
      <form
        className={styles.give}
        onSubmit={(e) => {
          e.preventDefault()
          if (days) void act(() => setUserPlan(user.id, { plan: 'pro_monthly', days }), `${user.name} has Pro for ${days} days.`)
        }}
      >
        <NumberInput label="Days of Pro" value={days} onChange={setDays} step={1} min={1} />
        <Button variant="primary" type="submit" disabled={busy || !days}>
          Give Pro
        </Button>
        {giftOn && (
          <Button variant="secondary" disabled={busy} onClick={() => void act(() => setUserPlan(user.id, { plan: 'free' }), `${user.name}'s gift of Pro has ended.`)}>
            End the gift
          </Button>
        )}
      </form>
      <form
        className={styles.give}
        onSubmit={(e) => {
          e.preventDefault()
          if (credits) void act(() => addUserCredits(user.id, { credits }), `${formatQty(credits)} credits added for ${user.name}.`)
        }}
      >
        <NumberInput label="Credits" value={credits} onChange={setCredits} step={50} min={1} />
        <Button variant="primary" type="submit" disabled={busy || !credits}>
          Add credits
        </Button>
      </form>
      <p className={styles.small}>Pro given here is not a payment and never renews; it brings one month&apos;s credits, which end with it. Credits added never end.</p>
    </section>
  )
}

const PARTS = [
  { value: 'manage', label: 'Plan and credits' },
  { value: 'activity', label: 'Activity' },
  { value: 'orders', label: 'Orders' },
  { value: 'payments', label: 'Payments' },
] as const

function Facts({ user, today }: { user: AdminUser; today: number }) {
  return (
    <dl className={`${side.facts} ${styles.facts}`}>
      <div><dt>Joined</dt><dd>{formatDate(user.joinedT)}</dd></div>
      <div><dt>Last sign-in</dt><dd>{user.lastSignInT === undefined ? MISSING : formatStamp(user.lastSignInT, today)}</dd></div>
      <div><dt>Paid</dt><dd>{user.paidPaise ? formatRupees(user.paidPaise) : MISSING}</dd></div>
      <div><dt>Paper trades</dt><dd>{formatQty(user.paperTrades)}</dd></div>
      <div><dt>Trade reviews</dt><dd>{formatQty(user.tradeChecks)}</dd></div>
      <div><dt>Credits used</dt><dd>{formatQty(user.creditsUsed)}</dd></div>
    </dl>
  )
}

function Activity({ detail, today }: { detail: AdminUserDetail; today: number }) {
  return (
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
          <p className={styles.small}>No credits spent.</p>
        ) : (
          detail.uses.map((u) => (
            <p key={u.what} className={styles.line}>
              {u.what}: {formatQty(u.count)} times, {formatQty(u.credits)} credits
            </p>
          ))
        )}
      </Part>
      <Part title="Trade reviews">
        {detail.tradeChecks.length === 0 ? (
          <p className={styles.small}>None yet.</p>
        ) : (
          detail.tradeChecks.map((t) => <p key={t} className={styles.line}>{formatStamp(t, today)}</p>)
        )}
      </Part>
    </div>
  )
}

type PersonProps = { id: string; today: number; onClose: () => void; onChanged: (user: AdminUser) => void }

function Person({ id, today, onClose, onChanged }: PersonProps) {
  const detail = useRequest(id, () => fetchAnalyticsUser(id))
  const [changed, setChanged] = useState<AdminUserDetail>()
  const [part, setPart] = useState<(typeof PARTS)[number]['value']>('manage')
  const shown = changed ?? detail.data
  const top = useRef<HTMLElement>(null)
  // On a phone the user opens under the list, out of sight without this.
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [id])
  const user = shown?.user
  const body = () => {
    if (!shown) return detail.failed ? <ErrorState message="Could not load this user." onRetry={detail.retry} /> : <Skeleton rows={6} />
    if (part === 'activity') return <Activity detail={shown} today={today} />
    if (part === 'orders') return <Orders detail={shown} today={today} />
    if (part === 'payments') return <Payments payments={shown.payments} withEmail={false} />
    return (
      <Manage
        user={shown.user}
        onChanged={(next) => {
          setChanged(next)
          onChanged(next.user)
        }}
      />
    )
  }
  return (
    <section ref={top} className={`${screen.panel} ${styles.person}`} aria-label={user?.name ?? 'User'}>
      <div className={styles.head}>
        <div>
          <h2>{user?.name ?? 'User'}</h2>
          {user && <p className={styles.small}>{user.email}, {user.phoneVerified ? 'phone verified' : 'phone not verified'}</p>}
        </div>
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
      {user && <Facts user={user} today={today} />}
      <div className={screen.panelHead}><Tabs label="User" tabs={PARTS} value={part} onChange={setPart} /></div>
      <div key={part} className={`${screen.body} ${styles.part}`} tabIndex={0}>{body()}</div>
    </section>
  )
}

const LISTS = (data: AdminAnalytics) => [
  { value: 'users' as const, label: 'Users', count: data.users.length },
  { value: 'payments' as const, label: 'Payments', count: data.payments.length },
]

export function Analytics() {
  const overview = useRequest('analytics', fetchAnalytics, REFRESH_MS)
  // A user changed here shows as changed in the list until the next minute's figures, which already have it.
  const [changed, setChanged] = useState<Record<string, AdminUser & { at: number }>>({})
  const [list, setList] = useState<'users' | 'payments'>('users')
  const [params, setParams] = useSearchParams()
  const selected = params.get('user') ?? undefined
  if (overview.error instanceof ApiError && overview.error.status === 404) return <Navigate to="/" replace />
  const data = overview.data
  const today = data ? istDayStart(data.t) : 0
  const select = (id: string | undefined) => setParams(id ? { user: id } : {}, { replace: true })
  const users = data ? data.users.map((u) => (changed[u.id] && changed[u.id].at > data.t ? changed[u.id] : u)) : []
  return (
    <div className={screen.screen}>
      <Head data={data} today={today} />
      {overview.failed ? (
        <ErrorState message="Could not load the analytics." onRetry={overview.retry} />
      ) : !data ? (
        <Skeleton rows={8} />
      ) : (
        <div className={screen.columns} data-detail="">
          <section className={screen.panel} aria-label={list === 'users' ? 'Users' : 'Payments'}>
            <div className={screen.panelHead}><Tabs label="Lists" tabs={LISTS(data)} value={list} onChange={setList} /></div>
            {list === 'users' ? <Users users={users} today={today} selected={selected} onSelect={select} /> : <div className={screen.body}><Payments payments={data.payments} /></div>}
          </section>
          {selected ? (
            <Person
              key={selected}
              id={selected}
              today={today}
              onClose={() => select(undefined)}
              onChanged={(user) => setChanged((all) => ({ ...all, [user.id]: { ...user, at: Date.now() } }))}
            />
          ) : (
            <section className={screen.panel} aria-label="Funnel">
              <div className={styles.head}>
                <div>
                  <h2>Funnel</h2>
                  <p className={styles.small}>How far users go, as a share of all sign-ups. Open a user to give Pro or credits.</p>
                </div>
              </div>
              <div className={screen.scroll}><Funnel data={data} /></div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
