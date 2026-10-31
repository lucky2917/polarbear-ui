import table from '../components/Table.module.css'
import type { Trade } from '../data/contract.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatStamp } from '../format.ts'
import { openable } from './OrdersTable.tsx'

type Props = {
  trades: Trade[]
  today: number
  /** The last column: realised P&L for trade history (7.6), else the order id (7.5). */
  pnl?: boolean
  onOpen?: (trade: Trade) => void
}

/** UI-SPEC 7.5 Executed tab and 7.6 Trade history: one row per fill. */
export function TradesTable({ trades, today, pnl = false, onOpen }: Props) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Trades">
        <thead>
          <tr>
            <th className={table.num}>Time</th>
            <th>Symbol</th>
            <th>Side</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Price</th>
            <th className={table.num}>Charges</th>
            {pnl ? <th className={table.num}>Realised P&amp;L</th> : <th className={table.num}>Order id</th>}
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => (
            <tr key={t.id} {...openable(onOpen && (() => onOpen(t)))}>
              <td className={table.num}>{formatStamp(t.t, today)}</td>
              <td>{t.symbol}</td>
              <td className={t.side === 'buy' ? table.buy : table.sell}>{t.side === 'buy' ? 'Buy' : 'Sell'}</td>
              <td className={table.num}>{formatQty(t.qty)}</td>
              <td className={table.num}>{formatPrice(t.price)}</td>
              <td className={table.num}>{formatMoney(t.charges)}</td>
              {pnl ? (
                <td className={table.num} data-sign={Math.sign(t.realisedPnl)}>{formatMoneyChange(t.realisedPnl)}</td>
              ) : (
                <td className={table.num}>{t.orderId}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
