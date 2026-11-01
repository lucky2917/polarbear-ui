import { Wallet } from 'lucide-react'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatQty, MISSING } from '../format.ts'
import styles from './TopBar.module.css'

/** UI-SPEC 6.1: the wallet's balance, the missing-value glyph until the engine has said it (D-49), nothing on an engine without credits. */
export function Credits() {
  const wallet = useValue(billing)
  if (wallet === null) return null
  const balance = wallet === undefined ? MISSING : formatQty(wallet.balance)
  return (
    <span className={styles.credits} data-tour="credits" role="status" aria-label={`Credits: ${balance}`}>
      <Wallet size={16} strokeWidth={1.5} aria-hidden="true" className={styles.coins} />
      <span className={styles.balance}>{balance}</span>
      <span className={styles.creditsWord}>credits</span>
    </span>
  )
}
