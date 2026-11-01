// UI-SPEC 7.2 bottom dock: Positions, Orders, Holdings, Trades, Alerts, News and, for whoever may watch the agents,
// their thinking live; resizable from its top edge, height remembered in this browser.

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import { CompactMind } from '../agent/mind/MindView.tsx'
import { Chip } from '../components/Chip.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { useSelectedAccount } from '../data/accounts.ts'
import type { Alert, LimitUsage } from '../data/contract.ts'
import { holdings, istDayStart, news, orders, positionKey, positions, useDerived, useNow, useValue } from '../data/live.ts'
import { fetchAgents, fetchPortfolio, fetchTrades } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatStamp, formatTime, MISSING } from '../format.ts'
import { HoldingsTable } from '../trading/HoldingsTable.tsx'
import { NewsList } from '../trading/NewsList.tsx'
import { isOpen, TodaysOrders } from '../trading/OrdersTable.tsx'
import { PositionsTable } from '../trading/PositionsTable.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import styles from './Dock.module.css'

export type DockTab = 'positions' | 'orders' | 'holdings' | 'trades' | 'alerts' | 'news' | 'agents'

const LIMITS_MS = 15_000
const LIMIT_WORDS: Record<LimitUsage['state'], string> = { ok: 'OK', near: 'Near', blocked: 'Blocked' }

/** UI-SPEC 7.2a, D-64: the day's P&L, charges and the engine's loss budget, beside the tabs. */
function DaySummary({ accountId }: { accountId: string | undefined }) {
  const account = useSelectedAccount()
  const usage = useRequest(accountId && `loss-budget|${accountId}`, () => fetchPortfolio(accountId!, '1w'), LIMITS_MS)
  const loss = usage.data?.limits.find((l) => l.id === 'daily_loss')
  const used = loss && loss.limit > 0 ? Math.min(100, (loss.value / loss.limit) * 100) : undefined
  return (
    <dl className={styles.summary} aria-label="Today">
      <div>
        <dt>Day P&amp;L</dt>
        <dd data-sign={account ? Math.sign(account.dayPnl) : 0}>{account ? formatMoneyChange(account.dayPnl) : MISSING}</dd>
      </div>
      <div>
        <dt>Charges</dt>
        <dd>{account ? formatMoney(account.chargesToday) : MISSING}</dd>
      </div>
      <div className={styles.budget} title={loss ? `Today's loss ${loss.value.toFixed(2)}% of a ${loss.limit}% limit` : undefined}>
        <dt>Loss budget</dt>
        <dd data-state={loss?.state}>
          <span className={styles.meter} aria-hidden="true"><span style={{ width: `${used ?? 0}%` }} /></span>
          {loss ? LIMIT_WORDS[loss.state] : MISSING}
        </dd>
      </div>
    </dl>
  )
}

/** Today's big-move and filing alerts (UI-SPEC 7.2a), with how late they arrive on a free plan. */
function AlertsList({ items, delayedMinutes, today }: { items: Alert[]; delayedMinutes?: number; today: number }) {
  return (
    <>
      {delayedMinutes !== undefined && (
        <p className={styles.gate}>
          Alerts reach free plans {delayedMinutes} minutes late. <Link to="/pricing">Pro gets them as they happen</Link>.
        </p>
      )}
      {items.length === 0 ? (
        <p className={table.empty}>No alerts today.</p>
      ) : (
        <ul className={styles.alerts} aria-label="Alerts">
          {items.map((a, i) => (
            <li key={`${a.symbol}|${a.t}|${i}`}>
              <span className={styles.time}>{a.t >= today ? formatTime(a.t) : formatStamp(a.t, today)}</span>
              <Link to={`/predictions/${encodeURIComponent(a.symbol)}`} className={styles.alertSymbol}>{a.symbol}</Link>
              {a.kind === 'risk' ? <Chip tone="warn">Big-move risk {a.risk === undefined ? '' : `${(a.risk * 100).toFixed(1)}%`}</Chip> : <Chip tone="muted">{a.category ?? 'Filing'}</Chip>}
              <span className={styles.alertText}>{a.text}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

const KEY = 'pb-dock-height'
const MIN = 160
const MAX = 480
const DEFAULT = 264

function rememberedHeight(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return n >= MIN && n <= MAX ? n : DEFAULT
  } catch {
    return DEFAULT
  }
}

type Props = {
  accountId: string | undefined
  tab: DockTab
  onTab: (tab: DockTab) => void
  watched: Set<string>
  alerts: Alert[]
  delayedMinutes?: number
}

export function Dock({ accountId, tab, onTab, watched, alerts, delayedMinutes }: Props) {
  const [height, setHeight] = useState(rememberedHeight)
  const [mineOnly, setMineOnly] = useState(false)
  const now = useNow()
  const drag = useRef<{ y: number; h: number }>(undefined)
  const open = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId && p.qty !== 0).length)
  const working = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId && isOpen(o)).length)
  const held = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).length)
  const items = useValue(news)
  const today = istDayStart(now)
  // The agents' thinking is the owner's, or everyone's once the engine makes the agents public (7.13).
  const agentList = useRequest('dock-agents', fetchAgents)
  const watchAgents = agentList.data !== undefined && (agentList.data.editable || agentList.data.public)
  // Today's fills, read again whenever an order fills, for the Trades tab and each position's charges (D-63).
  const filled = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId).reduce((n, o) => n + o.filledQty, 0))
  const fills = useRequest(accountId && `dock-trades|${accountId}|${filled}|${today}`, () => fetchTrades({ account: accountId!, from: today }))
  const charges = useMemo(() => {
    if (!fills.data) return undefined
    const paid = new Map<string, number>()
    for (const t of fills.data.items) {
      const key = positionKey(t)
      paid.set(key, (paid.get(key) ?? 0) + t.charges)
    }
    return paid
  }, [fills.data])

  function start(event: ReactPointerEvent) {
    drag.current = { y: event.clientY, h: height }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: ReactPointerEvent) {
    if (!drag.current) return
    setHeight(Math.min(MAX, Math.max(MIN, drag.current.h + drag.current.y - event.clientY)))
  }
  function end() {
    drag.current = undefined
    try {
      localStorage.setItem(KEY, String(height))
    } catch {
      // The height then lasts for this tab only.
    }
  }

  const shownNews = mineOnly ? items.filter((n) => watched.has(n.symbol)) : items
  return (
    <section className={styles.dock} style={{ height }} aria-label="Dock">
      <div
        className={styles.handle}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize dock"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={height}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
      />
      <div className={styles.bar}>
        <Tabs
          label="Dock"
          value={tab}
          onChange={onTab}
          tabs={[
            { value: 'positions', label: 'Positions', count: open },
            { value: 'orders', label: 'Orders', count: working },
            { value: 'holdings', label: 'Holdings', count: held },
            { value: 'trades', label: 'Trades', count: fills.data?.items.length },
            { value: 'alerts', label: 'Alerts', count: alerts.length },
            { value: 'news', label: 'News' },
            ...(watchAgents ? [{ value: 'agents' as const, label: 'Agents' }] : []),
          ]}
        />
        {tab === 'orders' && <Link to="/orders" className={styles.link}>All orders</Link>}
        {tab === 'agents' && <Link to="/agent?view=mind" className={styles.link}>Open the full view</Link>}
        {tab === 'news' && (
          <label className={styles.toggle}>
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            Watchlist and positions only
          </label>
        )}
        <DaySummary accountId={accountId} />
      </div>
      <div className={styles.body}>
        {tab === 'positions' && <PositionsTable accountId={accountId} charges={charges} />}
        {tab === 'orders' && <TodaysOrders accountId={accountId} now={now} />}
        {tab === 'holdings' && <HoldingsTable accountId={accountId} />}
        {tab === 'trades' && (fills.data ? (fills.data.items.length > 0 ? <TradesTable trades={fills.data.items} today={today} /> : <p className={table.empty}>No fills today.</p>) : fills.failed ? <p className={table.empty}>Today's fills could not be loaded.</p> : null)}
        {tab === 'alerts' && <AlertsList items={alerts} delayedMinutes={delayedMinutes} today={today} />}
        {tab === 'news' && <NewsList items={shownNews} empty="No announcements yet." />}
        {tab === 'agents' && watchAgents && <CompactMind />}
      </div>
    </section>
  )
}
