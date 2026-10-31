import { useSelectedAccount } from '../data/accounts.ts'
import { feeds, useAll } from '../data/live.ts'
import { formatQty } from '../format.ts'
import styles from './StatusBar.module.css'

const SOURCE_NAMES: Record<string, string> = {
  angelone: 'Angel One',
  sim: 'Simulated feed',
  nse_news: 'NSE news',
  nse_holidays: 'NSE holidays',
  core_edge: 'Morning Edge',
  core_alerts: 'Live alerts',
}

/** UI-SPEC 6.1: build, feed sources with their state, message rate and the selected account. */
export function StatusBar({ version }: { version: string }) {
  const list = useAll(feeds)
  const account = useSelectedAccount()
  const rate = list.reduce((sum, f) => sum + f.msgsPerSec, 0)
  return (
    <footer className={styles.bar}>
      <span>engine {version}</span>
      {list.map((f) => (
        <span key={f.source} className={styles.feed} title={f.reason}>
          <span className={styles.dot} data-state={f.state} />
          {SOURCE_NAMES[f.source] ?? f.source}
        </span>
      ))}
      <span>{formatQty(rate)} msg/s</span>
      <span className={styles.spacer} />
      {account && <span>account {account.id}</span>}
    </footer>
  )
}
