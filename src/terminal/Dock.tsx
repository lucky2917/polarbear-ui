// UI-SPEC 7.2 bottom deck: the live tape of the agent's orders, alerts and filings (D-101), then Positions, Orders,
// Holdings, Trades and, for whoever may watch the agents, their thinking live; resizable from its top edge, height
// remembered in this browser.

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CompactMind } from '../agent/mind/MindView.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { holdings, istDayStart, orders, positionKey, positions, useDerived, useNow } from '../data/live.ts'
import { fetchAgents, fetchTrades } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { HoldingsTable } from '../trading/HoldingsTable.tsx'
import { isOpen, TodaysOrders } from '../trading/OrdersTable.tsx'
import { PositionsTable } from '../trading/PositionsTable.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import styles from './Dock.module.css'

export type DockTab = 'tape' | 'positions' | 'orders' | 'holdings' | 'trades' | 'agents'

const KEY = 'pb-dock-height'
const MIN = 120
const MAX = 480
const DEFAULT = 224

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
  tape: ReactNode
}

export function Dock({ accountId, tab, onTab, tape }: Props) {
  const [height, setHeight] = useState(rememberedHeight)
  const now = useNow()
  const drag = useRef<{ y: number; h: number }>(undefined)
  const open = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId && p.qty !== 0).length)
  const working = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId && isOpen(o)).length)
  const held = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).length)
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
            { value: 'tape', label: 'Live tape' },
            { value: 'positions', label: 'Positions', count: open },
            { value: 'orders', label: 'Orders', count: working },
            { value: 'holdings', label: 'Holdings', count: held },
            { value: 'trades', label: 'Trades', count: fills.data?.items.length },
            ...(watchAgents ? [{ value: 'agents' as const, label: 'Agents' }] : []),
          ]}
        />
        {tab === 'orders' && <Link to="/orders" className={styles.link}>All orders</Link>}
        {tab === 'agents' && <Link to="/predictions/in-action?view=mind" className={styles.link}>Open the full view</Link>}
      </div>
      <div className={styles.body}>
        {tab === 'positions' && <PositionsTable accountId={accountId} charges={charges} />}
        {tab === 'orders' && <TodaysOrders accountId={accountId} now={now} />}
        {tab === 'holdings' && <HoldingsTable accountId={accountId} />}
        {tab === 'trades' && (fills.data ? (fills.data.items.length > 0 ? <TradesTable trades={fills.data.items} today={today} /> : <p className={table.empty}>No fills today.</p>) : fills.failed ? <p className={table.empty}>Today's fills could not be loaded.</p> : null)}
        {tab === 'tape' && tape}
        {tab === 'agents' && watchAgents && <CompactMind />}
      </div>
    </section>
  )
}
