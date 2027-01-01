import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { Modal } from '../components/Modal.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Popover } from '../components/Popover.tsx'
import table from '../components/Table.module.css'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { Position } from '../data/contract.ts'
import { positionKey, positions, quotes, useAll, useQuotesOf } from '../data/live.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { placeOrder, setExits } from '../data/trading.ts'
import { formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, MISSING } from '../format.ts'
import forms from './forms.module.css'

/** UI-SPEC 7.2: P&L moves with each new price; the engine's next position message replaces it. */
export function livePosition(p: Position) {
  const ltp = quotes.get(p.symbol)?.ltp ?? p.ltp
  const move = (ltp - p.ltp) * p.qty
  return { ltp, pnl: p.pnl + move, dayPnl: p.dayPnl + move }
}

const signOf = (n: number) => Math.sign(n)

function ExitsForm({ position, onDone }: { position: Position; onDone: () => void }) {
  const info = useSymbolInfo(position.symbol)
  const step = info?.tickSize ?? 5
  const [stop, setStop] = useState(position.stop)
  const [target, setTarget] = useState(position.target)
  const [error, setError] = useState<string>()
  async function save() {
    try {
      await setExits(position.accountId, position.symbol, { product: position.product, stop, target })
      toast(`Exits saved for ${position.symbol}`)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the exits.')
    }
  }
  return (
    <div className={forms.form}>
      <NumberInput label="Stop loss" value={stop} onChange={setStop} step={step} paise placeholder="None" />
      <NumberInput label="Target" value={target} onChange={setTarget} step={step} paise placeholder="None" />
      {error && <p role="alert" className={forms.error}>{error}</p>}
      <Button variant="secondary" onClick={() => void save()}>Save exits</Button>
    </div>
  )
}

/** Exits and a market exit for a position that is still open; nothing for one that is closed. */
export function PositionActions({ p }: { p: Position }) {
  const [editing, setEditing] = useState(false)
  const exitId = `exit-${positionKey(p).replace(/[^a-zA-Z0-9-]/g, '-')}`

  async function exit() {
    document.getElementById(exitId)?.hidePopover()
    try {
      await placeOrder({
        accountId: p.accountId,
        symbol: p.symbol,
        side: p.qty > 0 ? 'sell' : 'buy',
        product: p.product,
        kind: 'market',
        qty: Math.abs(p.qty),
        validity: 'day',
      })
      toast(`Exit order placed for ${p.symbol}`)
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Exit order failed.', 'error')
    }
  }

  if (p.qty === 0) return null
  return (
    <div className={table.actions}>
      <Button variant="ghost" size={28} onClick={() => setEditing(true)}>Modify</Button>
      <Button variant="ghost" size={28} popoverTarget={exitId}>Exit</Button>
      <Popover id={exitId} label={`Exit ${p.symbol}`}>
        <p className={forms.confirm}>Exit {formatQty(Math.abs(p.qty))} {p.symbol} at market?</p>
        <Button variant="danger" size={28} onClick={() => void exit()}>Exit position</Button>
      </Popover>
      <Modal open={editing} title={`Exits for ${p.symbol}`} onClose={() => setEditing(false)}>
        <ExitsForm position={p} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  )
}

function PositionRow({ p, charges }: { p: Position; charges?: Map<string, number> }) {
  const live = livePosition(p)
  const closed = p.qty === 0
  const cost = Math.abs(p.avgPrice * p.qty)
  const pnl = closed ? p.realisedPnl : live.pnl

  return (
    <tr className={closed ? table.muted : undefined}>
      <td>{p.symbol}</td>
      <td>{p.product === 'intraday' ? 'Intraday' : 'Delivery'}</td>
      <td className={table.num} data-sign={closed ? 0 : signOf(p.qty)}>{formatQty(p.qty)}</td>
      <td className={table.num}>{closed ? MISSING : formatPrice(p.avgPrice)}</td>
      <td className={table.num}>{formatPrice(live.ltp)}</td>
      <td className={table.num} data-sign={signOf(pnl)}>{formatMoneyChange(pnl)}</td>
      <td className={table.num} data-sign={signOf(pnl)}>{cost > 0 ? formatPercent((live.pnl / cost) * 100) : MISSING}</td>
      <td className={table.num} data-sign={signOf(live.dayPnl)}>{formatMoneyChange(live.dayPnl)}</td>
      {charges && <ChargesCells pnl={pnl} paid={charges.get(positionKey(p))} />}
      <td className={table.num}>{p.stop === undefined ? MISSING : formatPrice(p.stop)}</td>
      <td className={table.num}>{p.target === undefined ? MISSING : formatPrice(p.target)}</td>
      <td>
        <PositionActions p={p} />
      </td>
    </tr>
  )
}

/** UI-SPEC 7.2a, D-63: the charges paid on today's fills of this position, and the P&L after them. */
function ChargesCells({ pnl, paid }: { pnl: number; paid: number | undefined }) {
  if (paid === undefined) return <><td className={table.num}>{MISSING}</td><td className={table.num}>{MISSING}</td></>
  return (
    <>
      <td className={table.num}>{formatMoney(paid)}</td>
      <td className={table.num} data-sign={signOf(pnl - paid)}>{formatMoneyChange(pnl - paid)}</td>
    </>
  )
}

type TableProps = {
  accountId: string | undefined
  /** Today's fills' charges by position key; with it the table adds Charges and Net (the cockpit's dock). */
  charges?: Map<string, number>
}

export function PositionsTable({ accountId, charges }: TableProps) {
  const mine = useAll(positions).filter((p) => p.accountId === accountId)
  useQuotesOf(mine.map((p) => p.symbol))
  if (mine.length === 0) return <p className={table.empty}>No positions today. Buy or sell from the order ticket.</p>
  const totals = mine.reduce(
    (sum, p) => {
      const live = livePosition(p)
      return { pnl: sum.pnl + (p.qty === 0 ? p.realisedPnl : live.pnl), day: sum.day + live.dayPnl }
    },
    { pnl: 0, day: 0 },
  )
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Positions">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Product</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Avg price</th>
            <th className={table.num}>LTP</th>
            <th className={table.num}>P&amp;L</th>
            <th className={table.num}>P&amp;L %</th>
            <th className={table.num}>Day P&amp;L</th>
            {charges && <th className={table.num}>Charges</th>}
            {charges && <th className={table.num}>Net</th>}
            <th className={table.num}>Stop</th>
            <th className={table.num}>Target</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...mine].sort((a, b) => Number(a.qty === 0) - Number(b.qty === 0)).map((p) => <PositionRow key={positionKey(p)} p={p} charges={charges} />)}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>Total</td>
            <td className={table.num} data-sign={signOf(totals.pnl)}>{formatMoneyChange(totals.pnl)}</td>
            <td />
            <td className={table.num} data-sign={signOf(totals.day)}>{formatMoneyChange(totals.day)}</td>
            <td colSpan={charges ? 5 : 3} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
