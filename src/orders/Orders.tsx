// UI-SPEC 7.5 Orders: how many of today's paper orders are still open in the head, the selected account's orders or its
// fills on the left, paged by the engine, and the chosen order's whole life beside them.

import { Download, Search } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import screen from '../components/Screen.module.css'
import { StatusPill } from '../components/StatusPill.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { useSelectedAccount } from '../data/accounts.ts'
import type { Account, Order, OrderStatus, Side } from '../data/contract.ts'
import { istDayStart, orders, useAll, useNow } from '../data/live.ts'
import { fetchOrders, fetchTrades } from '../data/trading.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatPrice, formatQty, formatStamp, MISSING } from '../format.ts'
import { Fills } from '../trading/Fills.tsx'
import { isOpen, KIND_LABEL } from '../trading/OrdersTable.tsx'
import { Paged } from '../trading/Paged.tsx'
import { OrderLifecycle } from './OrderLifecycle.tsx'
import { RANGES, rangeStart, type RangeDays } from './range.ts'
import styles from './Orders.module.css'

type Tab = 'open' | 'executed' | 'all'

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'executed', label: 'Fills' },
  { value: 'all', label: 'All orders' },
] as const

const SIDES: readonly { value: '' | Side; label: string }[] = [
  { value: '', label: 'Buy and sell' },
  { value: 'buy', label: 'Buy' },
  { value: 'sell', label: 'Sell' },
]

const STATUSES: readonly { value: '' | OrderStatus; label: string }[] = [
  { value: '', label: 'Any status' },
  { value: 'working', label: 'Working' },
  { value: 'partial', label: 'Partially filled' },
  { value: 'filled', label: 'Filled' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
]

type ListProps = {
  ids: string[]
  /** Tells the page which orders the list shows, so the detail can open on the first of them. */
  onShown: (ids: string[]) => void
  children: ReactNode
}

function Shown({ ids, onShown, children }: ListProps) {
  const key = ids.join(',')
  useEffect(() => {
    onShown(key === '' ? [] : key.split(','))
    return () => onShown([])
  }, [key, onShown])
  return children
}

function OrderRows({ items, today, chosen, onPick }: { items: Order[]; today: number; chosen: string | undefined; onPick: (id: string) => void }) {
  // The page as the engine sent it, with any newer copy of a row from the stream.
  const live = new Map(useAll(orders).map((o) => [o.id, o]))
  const latest = (o: Order) => {
    const streamed = live.get(o.id)
    return streamed && streamed.updatedT >= o.updatedT ? streamed : o
  }
  return (
    <table className={`${table.table} ${screen.table} ${screen.two}`} aria-label="Orders">
      <thead>
        <tr>
          <th scope="col">Order</th>
          <th scope="col" className={table.num}>Filled</th>
          <th scope="col" className={table.num} data-hide="phone">Price</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {items.map(latest).map((o) => {
          const price = o.avgFillPrice ?? o.price
          return (
            <tr key={o.id} aria-selected={o.id === chosen} onClick={() => onPick(o.id)}>
              <td>
                <button type="button" className={screen.pick}>{o.symbol}</button>
                <small>{o.side === 'buy' ? 'Buy' : 'Sell'}, {KIND_LABEL[o.kind].toLowerCase()}, {o.product}</small>
              </td>
              <td className={table.num}>{formatQty(o.filledQty)} / {formatQty(o.qty)}</td>
              <td className={table.num} data-hide="phone">{price === undefined ? MISSING : formatPrice(price)}{o.trigger !== undefined && <small>trigger {formatPrice(o.trigger)}</small>}</td>
              <td><StatusPill status={o.status} reason={o.reason} /><small>{formatStamp(o.createdT, today)}</small></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** The one number for orders: how many of today's, from the stream, still wait to fill. */
function OrdersHero({ account, today, onExport }: { account: Account | undefined; today: number; onExport: () => void }) {
  const placed = useAll(orders).filter((o) => o.accountId === account?.id && o.createdT >= today)
  const open = placed.filter(isOpen).length
  const of = (status: OrderStatus) => formatQty(placed.filter((o) => o.status === status).length)
  return (
    <Hero
      label="Orders"
      title="Orders"
      figure={account && <HeroFigure value={formatQty(open)} words={`open ${open === 1 ? 'order' : 'orders'} now on ${account.name}`} />}
      figures={
        account && (
          <>
            <Figure label="Placed" note="today">{formatQty(placed.length)}</Figure>
            <Figure label="Filled" note="today">{of('filled')}</Figure>
            <Figure label="Cancelled" note="today">{of('cancelled')}</Figure>
            <Figure label="Rejected" note="today">{of('rejected')}</Figure>
          </>
        )
      }
      lede="Every paper order and fill on the account. Choose one to see its whole life, from placed to filled or cancelled."
      aside={account && <Button variant="secondary" onClick={onExport}><Download size={16} strokeWidth={1.5} aria-hidden="true" />Download trades</Button>}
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
  const [picked, setPicked] = useState<string>()
  const [shown, setShown] = useState<string[]>([])
  const [exporting, setExporting] = useState(false)

  const today = istDayStart(now)
  const from = rangeStart(Number(days), now)
  const applySymbol = (text: string) => setSymbol(text.trim().toUpperCase())
  const chosen = picked !== undefined && shown.includes(picked) ? picked : shown[0]
  const range = RANGES.find((r) => r.value === days)!.label.toLowerCase()

  function list(accountId: string) {
    if (tab === 'executed') {
      const query = { account: accountId, from, symbol }
      return (
        <Paged query={`fills|${JSON.stringify(query)}`} load={(cursor) => fetchTrades({ ...query, cursor })} empty={days === '1' ? 'No fills today.' : `No fills in the last ${range}.`} failed="Could not load the fills.">
          {(items) => (
            <Shown ids={items.map((t) => t.orderId)} onShown={setShown}>
              <Fills trades={items} today={today} chosen={chosen} onPick={setPicked} />
            </Shown>
          )}
        </Paged>
      )
    }
    const query = { account: accountId, from, symbol, side, status: tab === 'open' ? 'open' : status }
    const what = tab === 'open' ? 'open orders' : 'orders'
    return (
      <Paged query={`orders|${JSON.stringify(query)}`} load={(cursor) => fetchOrders({ ...query, cursor })} empty={days === '1' ? `No ${what} today.` : `No ${what} in the last ${range}.`} failed="Could not load the orders.">
        {(items) => (
          <Shown ids={items.map((o) => o.id)} onShown={setShown}>
            <OrderRows items={items} today={today} chosen={chosen} onPick={setPicked} />
          </Shown>
        )}
      </Paged>
    )
  }

  return (
    <div className={screen.screen}>
      <OrdersHero account={account} today={today} onExport={() => setExporting(true)} />
      {!account ? (
        <p className={screen.none}>No paper account yet. Open one from the account menu in the top bar.</p>
      ) : (
        <div className={screen.columns} data-detail="">
          <section className={screen.panel} aria-label={TABS.find((t) => t.value === tab)?.label}>
            <div className={screen.panelHead}><Tabs label="Orders" tabs={TABS} value={tab} onChange={setTab} /></div>
            <div className={screen.tools}>
              <label className={screen.search}>
                <Search size={15} strokeWidth={1.5} aria-hidden="true" />
                <input
                  aria-label="Symbol"
                  placeholder="Symbol"
                  defaultValue={symbol}
                  onBlur={(e) => applySymbol(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && applySymbol(e.currentTarget.value)}
                />
              </label>
              {tab !== 'executed' && (
                <select className={screen.select} aria-label="Side" value={side} onChange={(e) => setSide(e.target.value as '' | Side)}>
                  {SIDES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              )}
              {tab === 'all' && (
                <select className={screen.select} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as '' | OrderStatus)}>
                  {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              )}
              <select className={`${screen.select} ${styles.range}`} aria-label="Date range" value={days} onChange={(e) => setDays(e.target.value as RangeDays)}>
                {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div className={screen.body}>{list(account.id)}</div>
          </section>
          <section className={screen.panel} aria-label="Order">
            {chosen ? (
              <OrderLifecycle key={chosen} id={chosen} today={today} />
            ) : (
              <div className={styles.none}>
                <h2>An order's life shows here</h2>
                <p>Place a paper order from the Terminal. Each step of it, from placed to filled, then shows here with its price and time.</p>
              </div>
            )}
          </section>
          <ExportDialog open={exporting} onClose={() => setExporting(false)} sources={[{ id: account.id, name: account.name, accountId: account.id, journal: false }]} />
        </div>
      )}
    </div>
  )
}
