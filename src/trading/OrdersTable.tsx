import { useState } from 'react'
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

/** Modify and Cancel for an order that still waits; nothing for one that is done. */
export function OrderActions({ o }: { o: Order }) {
  const [editing, setEditing] = useState(false)
  async function cancel() {
    try {
      await cancelOrder(o.id)
      toast(`Order ${o.id} cancelled`)
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Could not cancel the order.', 'error')
    }
  }
  if (!isOpen(o)) return null
  return (
    <div className={table.actions}>
      {o.kind !== 'market' && <Button variant="ghost" size={28} onClick={() => setEditing(true)}>Modify</Button>}
      <Button variant="ghost" size={28} onClick={() => void cancel()}>Cancel</Button>
      <Modal open={editing} title={`Modify order ${o.id}`} onClose={() => setEditing(false)}>
        <ModifyForm order={o} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  )
}

function OrderRow({ o, today }: { o: Order; today: number }) {
  return (
    <tr>
      <td className={table.num}>{formatStamp(o.createdT, today)}</td>
      <td>{o.symbol}</td>
      <td className={o.side === 'buy' ? table.buy : table.sell}>{o.side === 'buy' ? 'Buy' : 'Sell'}</td>
      <td>{KIND_LABEL[o.kind]}</td>
      <td className={table.num}>{formatQty(o.filledQty)} / {formatQty(o.qty)}</td>
      <td className={table.num}>{o.avgFillPrice !== undefined ? formatPrice(o.avgFillPrice) : o.price !== undefined ? formatPrice(o.price) : MISSING}</td>
      <td className={table.num}>{o.trigger === undefined ? MISSING : formatPrice(o.trigger)}</td>
      <td><StatusPill status={o.status} reason={o.reason} /></td>
      <td><OrderActions o={o} /></td>
    </tr>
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
        <thead>
          <tr>
            <th className={table.num}>Time</th>
            <th>Symbol</th>
            <th>Side</th>
            <th>Type</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Price</th>
            <th className={table.num}>Trigger</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {mine.map((o) => <OrderRow key={o.id} o={o} today={from} />)}
        </tbody>
      </table>
    </div>
  )
}
