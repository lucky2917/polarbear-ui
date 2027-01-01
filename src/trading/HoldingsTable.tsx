import table from '../components/Table.module.css'
import type { Holding } from '../data/contract.ts'
import { holdingKey, holdings, quotes, useAll, useQuotesOf } from '../data/live.ts'
import { formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, MISSING } from '../format.ts'

/** Moves the engine's holding to the latest price until its next holding message. */
export function liveHolding(h: Holding) {
  const ltp = quotes.get(h.symbol)?.ltp ?? h.ltp
  const move = (ltp - h.ltp) * h.qty
  return { ltp, value: ltp * h.qty, pnl: h.pnl + move, dayChange: h.dayChange + move }
}

const signOf = (n: number) => Math.sign(n)

/** UI-SPEC 7.2: delivery shares. */
export function HoldingsTable({ accountId }: { accountId: string | undefined }) {
  const mine = useAll(holdings).filter((h) => h.accountId === accountId)
  useQuotesOf(mine.map((h) => h.symbol))
  if (mine.length === 0) return <p className={table.empty}>No holdings. Delivery buys become holdings after the session.</p>
  const rows = mine.map((h) => ({ h, live: liveHolding(h) }))
  const totals = rows.reduce(
    (sum, { h, live }) => ({ cost: sum.cost + h.avgPrice * h.qty, value: sum.value + live.value, pnl: sum.pnl + live.pnl, day: sum.day + live.dayChange }),
    { cost: 0, value: 0, pnl: 0, day: 0 },
  )
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Holdings">
        <thead>
          <tr>
            <th>Symbol</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Avg price</th>
            <th className={table.num}>LTP</th>
            <th className={table.num}>Current value</th>
            <th className={table.num}>P&amp;L</th>
            <th className={table.num}>P&amp;L %</th>
            <th className={table.num}>Day change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ h, live }) => {
            const cost = h.avgPrice * h.qty
            return (
              <tr key={holdingKey(h)}>
                <td>{h.symbol}</td>
                <td className={table.num}>{formatQty(h.qty)}</td>
                <td className={table.num}>{formatPrice(h.avgPrice)}</td>
                <td className={table.num}>{formatPrice(live.ltp)}</td>
                <td className={table.num}>{formatMoney(live.value)}</td>
                <td className={table.num} data-sign={signOf(live.pnl)}>{formatMoneyChange(live.pnl)}</td>
                <td className={table.num} data-sign={signOf(live.pnl)}>{cost > 0 ? formatPercent((live.pnl / cost) * 100) : MISSING}</td>
                <td className={table.num} data-sign={signOf(live.dayChange)}>{formatMoneyChange(live.dayChange)}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>Total</td>
            <td className={table.num}>{formatMoney(totals.value)}</td>
            <td className={table.num} data-sign={signOf(totals.pnl)}>{formatMoneyChange(totals.pnl)}</td>
            <td className={table.num} data-sign={signOf(totals.pnl)}>{totals.cost > 0 ? formatPercent((totals.pnl / totals.cost) * 100) : MISSING}</td>
            <td className={table.num} data-sign={signOf(totals.day)}>{formatMoneyChange(totals.day)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
