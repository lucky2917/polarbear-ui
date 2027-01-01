// UI-SPEC 7.5 Orders: how many of today's paper orders are still open in the hero, then the selected
// account's orders, or its fills, over a date range, paged by the engine. A row opens the order's lifecycle
// in a side panel.

import { Download } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { Modal } from '../components/Modal.tsx'
import { Segmented } from '../components/Segmented.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { useSelectedAccount } from '../data/accounts.ts'
import type { Account, Order, OrderStatus, Side } from '../data/contract.ts'
import { istDayStart, orders, useAll, useNow } from '../data/live.ts'
import { fetchOrders, fetchTrades, type OrdersQuery, type TradesQuery } from '../data/trading.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatQty } from '../format.ts'
import forms from '../trading/forms.module.css'
import { OrderHead, OrderRow } from '../trading/OrdersTable.tsx'
import { Paged } from '../trading/Paged.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import { OrderLifecycle } from './OrderLifecycle.tsx'
import { RANGES, rangeStart, type RangeDays } from './range.ts'
import styles from './Orders.module.css'

type Tab = 'open' | 'executed' | 'all'

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'executed', label: 'Executed' },
  { value: 'all', label: 'All' },
] as const

const SIDES = [
  { value: '', label: 'All' },
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
] as const

const STATUSES: readonly { value: '' | OrderStatus; label: string }[] = [
  { value: '', label: 'Any status' },
  { value: 'working', label: 'Working' },
  { value: 'partial', label: 'Partially filled' },
  { value: 'filled', label: 'Filled' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
]

function OrderList({ query, today, empty, onOpen }: { query: OrdersQuery; today: number; empty: string; onOpen: (id: string) => void }) {
  // The page as the engine sent it, with any newer copy of a row from the stream.
  const live = new Map(useAll(orders).map((o) => [o.id, o]))
  const latest = (o: Order) => {
    const streamed = live.get(o.id)
    return streamed && streamed.updatedT >= o.updatedT ? streamed : o
  }
  return (
    <Paged query={JSON.stringify(query)} load={(cursor) => fetchOrders({ ...query, cursor })} empty={empty} failed="Could not load the orders.">
      {(items) => (
        <div className={table.wrap}>
          <table className={table.table} aria-label="Orders">
            <OrderHead showProduct />
            <tbody>
              {items.map((o) => <OrderRow key={o.id} o={latest(o)} today={today} showProduct onOpen={() => onOpen(o.id)} />)}
            </tbody>
          </table>
        </div>
      )}
    </Paged>
  )
}

function TradeList({ query, today, onOpen }: { query: TradesQuery; today: number; onOpen: (id: string) => void }) {
  return (
    <Paged query={JSON.stringify(query)} load={(cursor) => fetchTrades({ ...query, cursor })} empty="No trades in this range." failed="Could not load the trades.">
      {(items) => <TradesTable trades={items} today={today} onOpen={(t) => onOpen(t.orderId)} />}
    </Paged>
  )
}

const OPEN = new Set<OrderStatus>(['working', 'partial'])

/** The one number for orders: how many of today's, from the stream, still wait to fill. */
function OrdersHero({ account, today }: { account: Account | undefined; today: number }) {
  const placed = useAll(orders).filter((o) => o.accountId === account?.id && o.createdT >= today)
  const open = placed.filter((o) => OPEN.has(o.status)).length
  return (
    <Hero
      label="Orders"
      title="Orders"
      figure={account && <HeroFigure value={formatQty(open)} words={`open ${open === 1 ? 'order' : 'orders'} now, of ${formatQty(placed.length)} placed today on ${account.name}.`} />}
      lede="Every paper order and fill on the account. Open a row to see its whole life, from placed to filled or cancelled."
    />
  )
}

export function Orders() {
  const account = useSelectedAccount()
  const now = useNow()
  const [tab, setTab] = useState<Tab>('open')
  const [days, setDays] = useState<RangeDays>('1')
  const [symbol, setSymbol] = useState('')
  const [side, setSide] = useState<'' | Side>('')
  const [status, setStatus] = useState<'' | OrderStatus>('')
  const [openId, setOpenId] = useState<string>()
  const [exporting, setExporting] = useState(false)

  const today = istDayStart(now)
  const from = rangeStart(Number(days), now)
  const applySymbol = (text: string) => setSymbol(text.trim().toUpperCase())

  return (
    <div className={styles.page}>
      <OrdersHero account={account} today={today} />
      {!account ? (
        <p className={`${styles.work} ${table.empty}`}>No paper account yet. Open one from the account menu in the top bar.</p>
      ) : (
        <div className={styles.work}>
          <div className={styles.bar}>
            <Tabs label="Orders" tabs={TABS} value={tab} onChange={setTab} />
          </div>
          <div className={styles.filters}>
            <Segmented label="Date range" options={RANGES} value={days} onChange={setDays} />
            <input
              className={`${forms.input} ${styles.symbol}`}
              aria-label="Symbol"
              placeholder="Symbol"
              defaultValue={symbol}
              onBlur={(e) => applySymbol(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applySymbol(e.currentTarget.value)}
            />
            {tab !== 'executed' && <Segmented label="Side" options={SIDES} value={side} onChange={setSide} />}
            {tab === 'all' && (
              <select className={styles.select} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as '' | OrderStatus)}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            )}
            <Button variant="secondary" className={styles.export} onClick={() => setExporting(true)}><Download size={16} strokeWidth={1.5} aria-hidden="true" />Download trades</Button>
          </div>
          <ExportDialog open={exporting} onClose={() => setExporting(false)} sources={[{ id: account.id, name: account.name, accountId: account.id, journal: false }]} />
          <section className={styles.list} aria-label={TABS.find((t) => t.value === tab)?.label}>
            {tab === 'executed' ? (
              <TradeList query={{ account: account.id, from, symbol }} today={today} onOpen={setOpenId} />
            ) : (
              <OrderList
                query={{ account: account.id, from, symbol, side, status: tab === 'open' ? 'open' : status }}
                today={today}
                empty={tab === 'open' ? 'No open orders in this range.' : 'No orders in this range.'}
                onOpen={setOpenId}
              />
            )}
          </section>
        </div>
      )}
      <Modal side open={openId !== undefined} title={`Order ${openId ?? ''}`} onClose={() => setOpenId(undefined)}>
        {openId !== undefined && <OrderLifecycle id={openId} today={today} />}
      </Modal>
    </div>
  )
}
