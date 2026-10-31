import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import { StatusPill } from '../components/StatusPill.tsx'
import table from '../components/Table.module.css'
import type { OrderEvent } from '../data/contract.ts'
import { orders, useKey } from '../data/live.ts'
import { fetchOrder } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatPrice, formatQty, formatStamp, MISSING } from '../format.ts'
import { KIND_LABEL } from '../trading/OrdersTable.tsx'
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
  const parts = [`Qty ${formatQty(e.qty)}`, `Filled ${formatQty(e.filledQty)}`]
  if (e.price !== undefined) parts.push(`Price ${formatPrice(e.price)}`)
  if (e.trigger !== undefined) parts.push(`Trigger ${formatPrice(e.trigger)}`)
  if (e.fillQty !== undefined) parts.push(`This fill ${formatQty(e.fillQty)} at ${price(e.fillPrice)}`)
  return parts.join(' · ')
}

/** UI-SPEC 7.5: the order and each step of its life, oldest first, from `GET /v0/orders/:id`. */
export function OrderLifecycle({ id, today }: { id: string; today: number }) {
  // A stream update to this order fetches its lifecycle again.
  const updated = useKey(orders, id)?.updatedT
  const detail = useRequest(`${id}|${updated ?? ''}`, () => fetchOrder(id))

  if (detail.failed) return <ErrorState message="Could not load this order." onRetry={detail.retry} />
  if (!detail.data) return <Skeleton rows={6} />
  const { order: o, events } = detail.data
  return (
    <div className={styles.lifecycle}>
      <dl className={styles.facts}>
        <div><dt>Symbol</dt><dd>{o.symbol}</dd></div>
        <div><dt>Side</dt><dd className={o.side === 'buy' ? table.buy : table.sell}>{o.side === 'buy' ? 'Buy' : 'Sell'}</dd></div>
        <div><dt>Type</dt><dd>{KIND_LABEL[o.kind]}</dd></div>
        <div><dt>Product</dt><dd>{o.product === 'intraday' ? 'Intraday' : 'Delivery'}</dd></div>
        <div><dt>Validity</dt><dd>{o.validity === 'day' ? 'Day' : 'IOC'}</dd></div>
        <div><dt>Status</dt><dd><StatusPill status={o.status} reason={o.reason} /></dd></div>
        <div><dt>Filled / qty</dt><dd className={styles.mono}>{formatQty(o.filledQty)} / {formatQty(o.qty)}</dd></div>
        <div><dt>Price</dt><dd className={styles.mono}>{price(o.price)}</dd></div>
        <div><dt>Trigger</dt><dd className={styles.mono}>{price(o.trigger)}</dd></div>
        <div><dt>Average fill</dt><dd className={styles.mono}>{price(o.avgFillPrice)}</dd></div>
        <div><dt>Stop</dt><dd className={styles.mono}>{price(o.stop)}</dd></div>
        <div><dt>Target</dt><dd className={styles.mono}>{price(o.target)}</dd></div>
      </dl>
      <h3 className={styles.panelTitle}>Lifecycle</h3>
      {events.length === 0 ? (
        <p className={table.empty}>The engine sent no events for this order.</p>
      ) : (
        <ol className={styles.events}>
          {events.map((e, i) => (
            <li key={i} data-kind={e.kind}>
              <div className={styles.eventHead}>
                <span className={styles.eventKind}>{EVENT_LABEL[e.kind]}</span>
                <time className={styles.mono}>{formatStamp(e.t, today)}</time>
              </div>
              <p className={styles.eventValues}>{eventValues(e)}</p>
              {e.reason && <p className={styles.reason}>{e.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
