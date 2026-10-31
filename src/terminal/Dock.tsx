// UI-SPEC 7.2 bottom dock: Positions, Orders, Holdings and News, resizable from its top edge,
// height remembered in this browser.

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import { Tabs } from '../components/Tabs.tsx'
import { holdings, news, orders, positions, useDerived, useNow, useValue } from '../data/live.ts'
import { HoldingsTable } from '../trading/HoldingsTable.tsx'
import { NewsList } from '../trading/NewsList.tsx'
import { isOpen, TodaysOrders } from '../trading/OrdersTable.tsx'
import { PositionsTable } from '../trading/PositionsTable.tsx'
import styles from './Dock.module.css'

export type DockTab = 'positions' | 'orders' | 'holdings' | 'news'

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

type Props = { accountId: string | undefined; tab: DockTab; onTab: (tab: DockTab) => void; watched: Set<string> }

export function Dock({ accountId, tab, onTab, watched }: Props) {
  const [height, setHeight] = useState(rememberedHeight)
  const [mineOnly, setMineOnly] = useState(false)
  const now = useNow()
  const drag = useRef<{ y: number; h: number }>(undefined)
  const open = useDerived(positions, (list) => list.filter((p) => p.accountId === accountId && p.qty !== 0).length)
  const working = useDerived(orders, (list) => list.filter((o) => o.accountId === accountId && isOpen(o)).length)
  const held = useDerived(holdings, (list) => list.filter((h) => h.accountId === accountId).length)
  const items = useValue(news)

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
            { value: 'news', label: 'News' },
          ]}
        />
        {tab === 'orders' && <Link to="/orders" className={styles.link}>All orders</Link>}
        {tab === 'news' && (
          <label className={styles.toggle}>
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            Watchlist and positions only
          </label>
        )}
      </div>
      <div className={styles.body}>
        {tab === 'positions' && <PositionsTable accountId={accountId} />}
        {tab === 'orders' && <TodaysOrders accountId={accountId} now={now} />}
        {tab === 'holdings' && <HoldingsTable accountId={accountId} />}
        {tab === 'news' && <NewsList items={shownNews} empty="No announcements yet." />}
      </div>
    </section>
  )
}
