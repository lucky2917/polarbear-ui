// The TopBar's feed state (UI-SPEC 6.1, 9.1) and the indices the market pulse shows.

import { Button } from '../components/Button.tsx'
import { isStale, quotes, session, useNow, useValue } from '../data/live.ts'
import { stream } from '../data/stream.ts'
import { MISSING } from '../format.ts'
import styles from './Indicators.module.css'

export const INDICES = ['NIFTY 50', 'NIFTY BANK', 'SENSEX', 'INDIA VIX']

/** UI-SPEC 9.1: the pill reads Stale when over 20% of the prices on screen are stale. */
const STALE_SHARE = 0.2

export function changePct(ltp: number, prevClose: number): number | undefined {
  return prevClose > 0 ? ((ltp - prevClose) / prevClose) * 100 : undefined
}

export function FeedPill({ compact = false }: { compact?: boolean }) {
  const connection = useValue(stream.connection)
  const rtt = useValue(stream.rtt)
  const phase = useValue(session)?.phase
  const now = useNow()

  if (connection === 'down') {
    return (
      <span className={styles.pill}>
        <span className={styles.dot} data-tone="down" />
        {!compact && 'Engine unreachable'}
        <Button variant="ghost" size={28} onClick={() => stream.retryNow()}>Retry</Button>
      </span>
    )
  }
  if (connection !== 'live') {
    return <span className={styles.pill}><span className={styles.dot} data-tone="warn" data-pulse />{!compact && (connection === 'connecting' ? 'Connecting' : 'Reconnecting')}</span>
  }
  if (phase === 'closed' || phase === 'holiday') {
    return <span className={styles.pill} aria-label="Feed idle: the market is closed"><span className={styles.dot} data-tone="dim" />{!compact && 'Feed idle'}</span>
  }
  const all = quotes.list()
  const stale = all.filter((q) => isStale(q, phase, now)).length
  if (all.length > 0 && stale / all.length > STALE_SHARE) {
    return <span className={styles.pill}><span className={styles.dot} data-tone="warn" />{!compact && 'Stale'}</span>
  }
  return (
    <span className={styles.pill}>
      <span className={styles.dot} data-tone="up" />
      {!compact && <>Live <span className={styles.rtt}>{rtt === undefined ? MISSING : `${rtt} ms`}</span></>}
    </span>
  )
}
