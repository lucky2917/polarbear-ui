// What an account holds, in two-line rows that fit beside its curve: today's positions and its delivery holdings.

import screen from '../components/Screen.module.css'
import table from '../components/Table.module.css'
import { holdingKey, holdings, positionKey, positions, useAll, useQuotesOf } from '../data/live.ts'
import { formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, formatShare, MISSING } from '../format.ts'
import { liveHolding } from '../trading/HoldingsTable.tsx'
import { livePosition, PositionActions } from '../trading/PositionsTable.tsx'

const ROWS = `${table.table} ${screen.table} ${screen.two} ${screen.plain}`
const ofCost = (pnl: number, cost: number) => (cost > 0 ? formatPercent((pnl / cost) * 100) : MISSING)

function exits(stop: number | undefined, target: number | undefined) {
  const parts = [stop !== undefined && `stop ${formatPrice(stop)}`, target !== undefined && `target ${formatPrice(target)}`].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : 'no exits set'
}

export function PositionRows({ accountId }: { accountId: string }) {
  const mine = useAll(positions).filter((p) => p.accountId === accountId)
  useQuotesOf(mine.map((p) => p.symbol))
  if (mine.length === 0) return <p className={screen.none}>No positions today. Buy or sell from the Terminal's order ticket.</p>
  const rows = [...mine]
    .sort((a, b) => Number(a.qty === 0) - Number(b.qty === 0))
    .map((p) => {
      const live = livePosition(p)
      return { p, ltp: live.ltp, pnl: p.qty === 0 ? p.realisedPnl : live.pnl }
    })
  const total = rows.reduce((sum, r) => sum + r.pnl, 0)
  return (
    <table className={ROWS} aria-label="Positions">
      <thead>
        <tr>
          <th scope="col">Position</th>
          <th scope="col" className={table.num}>Average</th>
          <th scope="col" className={table.num} data-hide="small">Price now</th>
          <th scope="col" className={table.num}>P&amp;L</th>
          <th scope="col"><span className={screen.hidden}>Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ p, ltp, pnl }) => {
          const closed = p.qty === 0
          return (
            <tr key={positionKey(p)} className={closed ? table.muted : undefined}>
              <td>{p.symbol}<small>{closed ? 'Closed' : `${p.qty > 0 ? 'Long' : 'Short'} ${formatQty(Math.abs(p.qty))}`}, {p.product}</small></td>
              <td className={table.num}>{closed ? MISSING : formatPrice(p.avgPrice)}{!closed && <small>{exits(p.stop, p.target)}</small>}</td>
              <td className={table.num} data-hide="small">{formatPrice(ltp)}</td>
              <td className={table.num}>
                <span data-sign={Math.sign(pnl)}>{formatMoneyChange(pnl)}</span>
                <small>{closed ? 'realised' : ofCost(pnl, Math.abs(p.avgPrice * p.qty))}</small>
              </td>
              <td><PositionActions p={p} /></td>
            </tr>
          )
        })}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td />
          <td data-hide="small" />
          <td className={table.num} data-sign={Math.sign(total)}>{formatMoneyChange(total)}</td>
          <td />
        </tr>
      </tfoot>
    </table>
  )
}

export function HoldingRows({ accountId, equity }: { accountId: string; equity: number }) {
  const mine = useAll(holdings).filter((h) => h.accountId === accountId)
  useQuotesOf(mine.map((h) => h.symbol))
  if (mine.length === 0) return <p className={screen.none}>No holdings. Delivery buys become holdings after the session.</p>
  const rows = mine.map((h) => ({ h, cost: h.avgPrice * h.qty, ...liveHolding(h) }))
  const total = rows.reduce((sum, r) => ({ cost: sum.cost + r.cost, value: sum.value + r.value, pnl: sum.pnl + r.pnl, day: sum.day + r.dayChange }), { cost: 0, value: 0, pnl: 0, day: 0 })
  return (
    <table className={ROWS} aria-label="Holdings">
      <thead>
        <tr>
          <th scope="col">Holding</th>
          <th scope="col" className={table.num} data-hide="small">Price now</th>
          <th scope="col" className={table.num}>Value</th>
          <th scope="col" className={table.num}>P&amp;L</th>
          <th scope="col" className={table.num} data-hide="phone">Today</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ h, cost, ltp, value, pnl, dayChange }) => (
          <tr key={holdingKey(h)}>
            <td>{h.symbol}<small>{formatQty(h.qty)} shares{h.sector && `, ${h.sector}`}</small></td>
            <td className={table.num} data-hide="small">{formatPrice(ltp)}<small>average {formatPrice(h.avgPrice)}</small></td>
            <td className={table.num}>{formatMoney(value)}<small>{equity > 0 ? `${formatShare(value / equity)} of equity` : MISSING}</small></td>
            <td className={table.num}><span data-sign={Math.sign(pnl)}>{formatMoneyChange(pnl)}</span><small>{ofCost(pnl, cost)}</small></td>
            <td className={table.num} data-hide="phone" data-sign={Math.sign(dayChange)}>{formatMoneyChange(dayChange)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td data-hide="small" />
          <td className={table.num}>{formatMoney(total.value)}</td>
          <td className={table.num}><span data-sign={Math.sign(total.pnl)}>{formatMoneyChange(total.pnl)}</span><small>{ofCost(total.pnl, total.cost)}</small></td>
          <td className={table.num} data-hide="phone" data-sign={Math.sign(total.day)}>{formatMoneyChange(total.day)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
