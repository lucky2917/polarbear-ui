import { Link } from 'react-router'
import type { Alert } from '../data/contract.ts'
import { formatShare, formatTime, MISSING } from '../format.ts'
import styles from './Predictions.module.css'

export function AlertList({ alerts }: { alerts: Alert[] }) {
  return (
    <ol className={styles.alerts}>
      {alerts.map((a, i) => (
        <li key={`${a.t}-${a.symbol}-${i}`} data-kind={a.kind}>
          <div className={styles.alertHead}>
            <time className={styles.numText}>{formatTime(a.t).slice(0, 5)}</time>
            <Link to={`/predictions/${encodeURIComponent(a.symbol)}`} className={styles.symbol}>{a.symbol}</Link>
            <span className={styles.alertKind}>
              {a.kind === 'risk' ? `Big-move risk ${a.risk === undefined ? MISSING : formatShare(a.risk)}` : a.category}
            </span>
          </div>
          <p>{a.text}</p>
        </li>
      ))}
    </ol>
  )
}
