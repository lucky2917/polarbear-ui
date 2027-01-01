import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import { StatusPill } from '../components/StatusPill.tsx'
import type { OrderEvent } from '../data/contract.ts'
import { orders, useKey } from '../data/live.ts'
import { fetchOrder } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatPrice, formatQty, formatStamp, MISSING } from '../format.ts'
import side from '../overview/SidePanel.module.css'
import { KIND_LABEL, OrderActions } from '../trading/OrdersTable.tsx'
import styles from './Orders.module.css'

const EVENT_LABEL: Record<OrderEvent['kind'], string> = {
  placed: 'Placed',
  modified: 'Modified',
  triggered: 'Triggered',
  partial: 'Partially filled',
  filled: 'Filled',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
}

const price = (paise: number | undefined) => (paise === undefined ? MISSING : formatPrice(paise))

function eventValues(e: OrderEvent): string {
  const parts = [`Filled ${formatQty(e.filledQty)} of ${formatQty(e.qty)}`]
  if (e.price !== undefined) parts.push(`price ${formatPrice(e.price)}`)
  if (e.trigger !== undefined) parts.push(`trigger ${formatPrice(e.trigger)}`)
  if (e.fillQty !== undefined) parts.push(`this fill ${formatQty(e.fillQty)} at ${price(e.fillPrice)}`)
  return parts.join(', ')
}

/** UI-SPEC 7.5: the order and each step of its life, oldest first, from `GET /v0/orders/:id`. */
export function OrderLifecycle({ id, today }: { id: string; today: number }) {
  // A stream update to this order fetches its lifecycle again.
  const updated = useKey(orders, id)?.updatedT
  const detail = useRequest(`${id}|${updated ?? ''}`, () => fetchOrder(id))

  if (detail.failed) return <ErrorState message="Could not load this order." onRetry={detail.retry} />
  if (!detail.data) return <Skeleton rows={6} />
  const { order: o, events } = detail.data
  const facts: [string, string][] = [
    ['Filled', `${formatQty(o.filledQty)} of ${formatQty(o.qty)}`],
    ['Average fill', price(o.avgFillPrice)],
    ['Type', KIND_LABEL[o.kind]],
    ['Product', o.product === 'intraday' ? 'Intraday' : 'Delivery'],
    ['Price', price(o.price)],
    ['Trigger', price(o.trigger)],
    ['Stop', price(o.stop)],
    ['Target', price(o.target)],
    ['Validity', o.validity === 'day' ? 'Day' : 'IOC'],
    ['Order id', o.id],
  ]
  return (
    <>
      <header className={styles.orderHead}>
        <div>
          <h2>{o.side === 'buy' ? 'Buy' : 'Sell'} {formatQty(o.qty)} {o.symbol}</h2>
          <StatusPill status={o.status} reason={o.reason} />
        </div>
        <OrderActions o={o} />
      </header>
      <div className={`${screen.scroll} ${styles.life}`} tabIndex={0}>
        <section aria-label="Lifecycle">
          {events.length === 0 ? (
            <p className={styles.eventValues}>The engine sent no events for this order.</p>
          ) : (
            <ol className={styles.events}>
              {events.map((e, i) => (
                <li key={i} data-kind={e.kind}>
                  <p className={styles.eventHead}>
                    <span>{EVENT_LABEL[e.kind]}</span>
                    <time>{formatStamp(e.t, today)}</time>
                  </p>
                  <p className={styles.eventValues}>{eventValues(e)}</p>
                  {e.reason && <p className={styles.reason}>{e.reason}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <dl className={`${side.facts} ${styles.facts}`}>
          {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <nav aria-label="More about this" className={side.links}>
          <Link to={`/symbol/${encodeURIComponent(o.symbol)}`}>Open {o.symbol}<ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" /></Link>
        </nav>
      </div>
    </>
  )
}
