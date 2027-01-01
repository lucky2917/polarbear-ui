import table from '../components/Table.module.css'
import type { Trade } from '../data/contract.ts'
import { formatMoney, formatPrice, formatQty, formatStamp } from '../format.ts'

/** UI-SPEC 7.2: one row per fill. */
export function TradesTable({ trades, today }: { trades: Trade[]; today: number }) {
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
            <th className={table.num}>Order id</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => (
            <tr key={t.id}>
              <td className={table.num}>{formatStamp(t.t, today)}</td>
              <td>{t.symbol}</td>
              <td className={t.side === 'buy' ? table.buy : table.sell}>{t.side === 'buy' ? 'Buy' : 'Sell'}</td>
              <td className={table.num}>{formatQty(t.qty)}</td>
              <td className={table.num}>{formatPrice(t.price)}</td>
              <td className={table.num}>{formatMoney(t.charges)}</td>
              <td className={table.num}>{t.orderId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
