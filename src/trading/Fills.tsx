// A list of fills in two-line rows, for the pages that show them beside something else: Orders and Portfolio.

import screen from '../components/Screen.module.css'
import table from '../components/Table.module.css'
import type { Trade } from '../data/contract.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatStamp } from '../format.ts'

type Props = { trades: Trade[]; today: number; chosen?: string; onPick?: (orderId: string) => void }

export function Fills({ trades, today, chosen, onPick }: Props) {
  return (
    <table className={`${table.table} ${screen.table} ${screen.two} ${onPick ? '' : screen.plain}`} aria-label="Trades">
      <thead>
        <tr>
          <th scope="col">Trade</th>
          <th scope="col" className={table.num}>Price</th>
          <th scope="col" className={table.num} data-hide="phone">Charges</th>
          <th scope="col" className={table.num}>Realised P&amp;L</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t) => (
          <tr key={t.id} aria-selected={onPick && t.orderId === chosen} onClick={onPick && (() => onPick(t.orderId))}>
            <td>
              {onPick ? <button type="button" className={screen.pick}>{t.symbol}</button> : t.symbol}
              <small>{t.side === 'buy' ? 'Bought' : 'Sold'} {formatQty(t.qty)}</small>
            </td>
            <td className={table.num}>{formatPrice(t.price)}<small>{formatStamp(t.t, today)}</small></td>
            <td className={table.num} data-hide="phone">{formatMoney(t.charges)}</td>
            <td className={table.num} data-sign={Math.sign(t.realisedPnl)}>{formatMoneyChange(t.realisedPnl)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
