import { Wallet as WalletIcon } from 'lucide-react'
import { walletOpen } from '../billing/Wallet.tsx'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatQty, MISSING } from '../format.ts'
import styles from './TopBar.module.css'

/** UI-SPEC 6.1: the wallet's balance, the missing-value glyph until the engine has said it (D-49); it opens the wallet. */
export function Credits() {
  const wallet = useValue(billing)
  const balance = wallet === undefined ? MISSING : formatQty(wallet.balance)
  return (
    <button type="button" className={styles.credits} data-tour="credits" aria-label={`Credits: ${balance}. Open your wallet`} onClick={() => walletOpen.set(true)}>
      <WalletIcon size={16} strokeWidth={1.5} aria-hidden="true" className={styles.coins} />
      <span className={styles.balance}>{balance}</span>
      <span className={styles.creditsWord}>credits</span>
    </button>
  )
}
