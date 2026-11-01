// The TopBar's live indicators (UI-SPEC 6.1, 9.1): index strip, market session and feed state.

import { Link } from 'react-router'
import { Button } from '../components/Button.tsx'
import type { SessionPhase } from '../data/contract.ts'
import { isStale, quotes, session, useNow, useQuote, useValue } from '../data/live.ts'
import { stream } from '../data/stream.ts'
import { formatPercent, formatPrice, MISSING } from '../format.ts'
import styles from './Indicators.module.css'

export const INDICES = ['NIFTY 50', 'NIFTY BANK', 'SENSEX', 'INDIA VIX']

/** UI-SPEC 9.1: the pill reads Stale when over 20% of the prices on screen are stale. */
const STALE_SHARE = 0.2

export function changePct(ltp: number, prevClose: number): number | undefined {
  return prevClose > 0 ? ((ltp - prevClose) / prevClose) * 100 : undefined
}

function IndexItem({ symbol }: { symbol: string }) {
  const q = useQuote(symbol)
  const pct = q && changePct(q.ltp, q.prevClose)
  return (
    <Link to={`/symbol/${encodeURIComponent(symbol)}`} className={styles.index}>
      <span className={styles.indexName}>{symbol}</span>
      <span className={styles.indexValue}>{q ? formatPrice(q.ltp) : MISSING}</span>
      <span className={styles.indexChange} data-sign={pct === undefined ? 0 : Math.sign(pct)}>
        {pct === undefined ? MISSING : formatPercent(pct)}
      </span>
    </Link>
  )
}

export function IndexStrip() {
  return (
    <nav aria-label="Indices" className={styles.strip}>
      {INDICES.map((s) => <IndexItem key={s} symbol={s} />)}
    </nav>
  )
}

const PHASE: Record<SessionPhase, { label: string; tone: string }> = {
  preopen: { label: 'Pre-open', tone: 'warn' },
  open: { label: 'Open', tone: 'up' },
  closed: { label: 'Closed', tone: 'dim' },
  holiday: { label: 'Holiday', tone: 'dim' },
}

export function SessionPill() {
  const s = useValue(session)
  if (!s) return <span className={styles.pill}><span className={styles.dot} data-tone="dim" />{MISSING}</span>
  const { label, tone } = PHASE[s.phase]
  return <span className={styles.pill} aria-label={`Market ${label}`}><span className={styles.dot} data-tone={tone} />{label}</span>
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
    return <span className={styles.pill}><span className={styles.dot} data-tone="dim" />{!compact && 'Connected'}</span>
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
