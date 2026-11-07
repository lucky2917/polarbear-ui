import { useSelectedAccount } from '../data/accounts.ts'
import type { LimitUsage } from '../data/contract.ts'
import { positions, useAll, useQuotesOf } from '../data/live.ts'
import { fetchPortfolio } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatMoney, formatMoneyChange, formatPrice, formatQty, MISSING } from '../format.ts'
import { livePosition } from '../trading/PositionsTable.tsx'
import styles from './OpenPositions.module.css'

const LIMITS_MS = 15_000
const LIMIT_WORDS: Record<LimitUsage['state'], string> = { ok: 'OK', near: 'Near', blocked: 'Blocked' }

/** UI-SPEC 7.2a, D-64: the day's P&L, charges and the engine's loss budget, beside the positions. */
function DaySummary({ accountId }: { accountId: string | undefined }) {
  const account = useSelectedAccount()
  const usage = useRequest(accountId && `loss-budget|${accountId}`, () => fetchPortfolio(accountId!, '1w'), LIMITS_MS)
  const loss = usage.data?.limits.find((l) => l.id === 'daily_loss')
  const used = loss && loss.limit > 0 ? Math.min(100, (loss.value / loss.limit) * 100) : undefined
  return (
    <dl className={styles.summary} aria-label="Today">
      <div>
        <dt>Day P&amp;L</dt>
        <dd data-sign={account ? Math.sign(account.dayPnl) : 0}>{account ? formatMoneyChange(account.dayPnl) : MISSING}</dd>
      </div>
      <div>
        <dt>Charges</dt>
        <dd>{account ? formatMoney(account.chargesToday) : MISSING}</dd>
      </div>
      <div className={styles.budget} title={loss ? `Today's loss ${loss.value.toFixed(2)}% of a ${loss.limit}% limit` : undefined}>
        <dt>Loss budget</dt>
        <dd data-state={loss?.state}>
          <span className={styles.meter} aria-hidden="true"><span style={{ width: `${used ?? 0}%` }} /></span>
          {loss ? LIMIT_WORDS[loss.state] : MISSING}
        </dd>
      </div>
    </dl>
  )
}

type Props = { accountId: string | undefined; onSelect: (symbol: string) => void; onManage: () => void }

/** The ticket's neighbour: the open positions at a glance, one line each; the deck's Positions tab manages them. */
export function OpenPositions({ accountId, onSelect, onManage }: Props) {
  const open = useAll(positions).filter((p) => p.accountId === accountId && p.qty !== 0)
  useQuotesOf(open.map((p) => p.symbol))
  return (
    <section className={styles.panel} aria-label="Open positions">
      <header className={styles.head}>
        <h2 className={styles.title}>Open positions</h2>
        {open.length > 0 && (
          <button type="button" className={styles.manage} onClick={onManage}>Manage</button>
        )}
      </header>
      <DaySummary accountId={accountId} />
      {open.length === 0 ? (
        <p className={styles.empty}>None open. Your paper trades show here with their P&amp;L.</p>
      ) : (
        <ul className={styles.list}>
          {open.map((p) => {
            const { pnl } = livePosition(p)
            const sign = Math.sign(pnl)
            return (
              <li key={`${p.symbol}|${p.product}`}>
                <button type="button" className={styles.row} onClick={() => onSelect(p.symbol)}>
                  <span className={styles.symbol}>{p.symbol}</span>
                  <span className={styles.qty}>{formatQty(p.qty)} at {formatPrice(p.avgPrice)}</span>
                  <span className={styles.pnl} data-sign={sign}>{[arrow(pnl), formatMoneyChange(pnl)].filter(Boolean).join(' ')}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
