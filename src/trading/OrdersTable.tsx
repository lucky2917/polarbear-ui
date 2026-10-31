import { useState, type KeyboardEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Modal } from '../components/Modal.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { StatusPill } from '../components/StatusPill.tsx'
import table from '../components/Table.module.css'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { Order, OrderKind } from '../data/contract.ts'
import { istDayStart, orders, useAll } from '../data/live.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { cancelOrder, modifyOrder } from '../data/trading.ts'
import { formatPrice, formatQty, formatStamp, MISSING } from '../format.ts'
import forms from './forms.module.css'

export const KIND_LABEL: Record<OrderKind, string> = { market: 'Market', limit: 'Limit', sl: 'SL', 'sl-m': 'SL-M' }

export const isOpen = (o: Order) => o.status === 'working' || o.status === 'partial'

/** A table row that opens on click, or on Enter while the row itself has focus. */
export function openable(open: (() => void) | undefined) {
  if (!open) return {}
  return {
    className: table.clickable,
    tabIndex: 0,
    onClick: open,
    onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.key !== 'Enter' || event.target !== event.currentTarget) return
      // Otherwise the same Enter would press the first button of a dialog this opens.
      event.preventDefault()
      open()
    },
  }
}

function ModifyForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const step = useSymbolInfo(order.symbol)?.tickSize ?? 5
  const [qty, setQty] = useState<number | undefined>(order.qty)
  const [price, setPrice] = useState(order.price)
  const [trigger, setTrigger] = useState(order.trigger)
  const [error, setError] = useState<string>()
  const priced = order.kind === 'limit' || order.kind === 'sl'
  const triggered = order.kind === 'sl' || order.kind === 'sl-m'
  async function save() {
    try {
      await modifyOrder(order.id, { qty, price: priced ? price : undefined, trigger: triggered ? trigger : undefined })
      toast(`Order ${order.id} modified`)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not modify the order.')
    }
  }
  return (
    <div className={forms.form}>
      <NumberInput label="Quantity" value={qty} onChange={setQty} step={1} min={1} />
      {priced && <NumberInput label="Price" value={price} onChange={setPrice} step={step} paise />}
      {triggered && <NumberInput label="Trigger" value={trigger} onChange={setTrigger} step={step} paise />}
      {error && <p role="alert" className={forms.error}>{error}</p>}
      <Button variant="secondary" disabled={!qty} onClick={() => void save()}>Save changes</Button>
    </div>
  )
}

type RowProps = { o: Order; today: number; onOpen?: (o: Order) => void; showProduct?: boolean }

export function OrderRow({ o, today, onOpen, showProduct = false }: RowProps) {
  const [editing, setEditing] = useState(false)
  async function cancel() {
    try {
      await cancelOrder(o.id)
      toast(`Order ${o.id} cancelled`)
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not cancel the order.', 'error')
    }
  }
  return (
    <tr {...openable(onOpen && (() => onOpen(o)))}>
      <td className={table.num}>{formatStamp(o.createdT, today)}</td>
      <td>{o.symbol}</td>
      <td className={o.side === 'buy' ? table.buy : table.sell}>{o.side === 'buy' ? 'Buy' : 'Sell'}</td>
      <td>{KIND_LABEL[o.kind]}</td>
      {showProduct && <td>{o.product === 'intraday' ? 'Intraday' : 'Delivery'}</td>}
      {showProduct && <td>{o.validity === 'day' ? 'Day' : 'IOC'}</td>}
      <td className={table.num}>{formatQty(o.filledQty)} / {formatQty(o.qty)}</td>
      <td className={table.num}>{o.avgFillPrice !== undefined ? formatPrice(o.avgFillPrice) : o.price !== undefined ? formatPrice(o.price) : MISSING}</td>
      <td className={table.num}>{o.trigger === undefined ? MISSING : formatPrice(o.trigger)}</td>
      <td><StatusPill status={o.status} reason={o.reason} /></td>
      <td onClick={(e) => e.stopPropagation()}>
        {isOpen(o) && (
          <div className={table.actions}>
            {o.kind !== 'market' && <Button variant="ghost" size={28} onClick={() => setEditing(true)}>Modify</Button>}
            <Button variant="ghost" size={28} onClick={() => void cancel()}>Cancel</Button>
            <Modal open={editing} title={`Modify order ${o.id}`} onClose={() => setEditing(false)}>
              <ModifyForm order={o} onDone={() => setEditing(false)} />
            </Modal>
          </div>
        )}
      </td>
    </tr>
  )
}

export function OrderHead({ showProduct = false }: { showProduct?: boolean }) {
  return (
    <thead>
      <tr>
        <th className={table.num}>Time</th>
        <th>Symbol</th>
        <th>Side</th>
        <th>Type</th>
        {showProduct && <th>Product</th>}
        {showProduct && <th>Validity</th>}
        <th className={table.num}>Qty</th>
        <th className={table.num}>Price</th>
        <th className={table.num}>Trigger</th>
        <th>Status</th>
        <th />
      </tr>
    </thead>
  )
}

/** UI-SPEC 7.2: today's orders for the account, newest first, from the stream. */
export function TodaysOrders({ accountId, now }: { accountId: string | undefined; now: number }) {
  const from = istDayStart(now)
  const mine = useAll(orders)
    .filter((o) => o.accountId === accountId && o.createdT >= from)
    .sort((a, b) => b.createdT - a.createdT)
  if (mine.length === 0) return <p className={table.empty}>No orders today.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Orders">
        <OrderHead />
        <tbody>
          {mine.map((o) => <OrderRow key={o.id} o={o} today={from} />)}
        </tbody>
      </table>
    </div>
  )
}
