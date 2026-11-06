// UI-SPEC 6.1a: the session band under the TopBar on every page: the session clock from the engine in the accent of
// the trading day (D-98), the four indices ticking with today's sparkline, the market's breadth and the person's day.
// The feed's state stays in the TopBar.

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Sparkline } from '../components/Sparkline.tsx'
import { todaysCloses } from '../data/candles.ts'
import { longCountdown, sessionClock } from '../data/clock.ts'
import { useSelectedAccount } from '../data/accounts.ts'
import type { Breadth } from '../data/contract.ts'
import { session, useNow, useQuote, useValue } from '../data/live.ts'
import { fetchMarkets } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatMoneyChange, formatPercent, formatPrice, formatQty, MISSING } from '../format.ts'
import { changePct, INDICES } from './Indicators.tsx'
import styles from './Pulse.module.css'

const MARKETS_MS = 30_000
const SHORT = { 'NIFTY 50': 'NIFTY 50', 'NIFTY BANK': 'BANK NIFTY', SENSEX: 'SENSEX', 'INDIA VIX': 'INDIA VIX' } as Record<string, string>

function useSpark(symbol: string, ltp: number | undefined): number[] {
  const [closes, setCloses] = useState<number[]>([])
  useEffect(() => {
    let alive = true
    void todaysCloses(symbol).then((c) => alive && setCloses(c))
    return () => {
      alive = false
    }
  }, [symbol])
  return ltp === undefined || closes.length === 0 ? closes : [...closes, ltp]
}

function Index({ symbol }: { symbol: string }) {
  const q = useQuote(symbol)
  const spark = useSpark(symbol, q?.ltp)
  const pct = q && changePct(q.ltp, q.prevClose)
  return (
    <Link to={`/symbol/${encodeURIComponent(symbol)}`} className={styles.index}>
      <span className={styles.name}>{SHORT[symbol] ?? symbol}</span>
      <span className={styles.value}>{q ? formatPrice(q.ltp) : MISSING}</span>
      <span className={styles.change} data-sign={pct === undefined ? 0 : Math.sign(pct)}>{pct === undefined ? MISSING : `${arrow(pct)} ${formatPercent(pct)}`}</span>
      <Sparkline values={spark} width={40} height={16} />
    </Link>
  )
}

function BreadthBar({ breadth, universe }: { breadth?: Breadth; universe?: number }) {
  const moved = breadth ? breadth.advances + breadth.declines + breadth.unchanged : 0
  if (!breadth || moved === 0) {
    return <span className={styles.breadth} aria-label="Breadth not available yet"><span className={styles.label}>Breadth</span>{MISSING}</span>
  }
  const up = (breadth.advances / moved) * 100
  const down = (breadth.declines / moved) * 100
  return (
    <span className={styles.breadth} aria-label={`${breadth.advances} advancing, ${breadth.declines} declining of ${universe ?? moved}`}>
      <span className={styles.up}>{formatQty(breadth.advances)} ▲</span>
      <span className={styles.bar} aria-hidden="true">
        <span className={styles.barUp} style={{ width: `${up}%` }} />
        <span className={styles.barDown} style={{ width: `${down}%` }} />
      </span>
      <span className={styles.down}>{formatQty(breadth.declines)} ▼</span>
    </span>
  )
}

// The clock already counts down within the day; a weekend's wait reads in days.
const LONG_WAIT_MS = 12 * 3_600_000

function SessionClock() {
  const s = useValue(session)
  const now = useNow()
  const wait = s && s.phase !== 'open' && s.phase !== 'preopen' && s.nextChange - now > LONG_WAIT_MS ? longCountdown(s.nextChange - now) : undefined
  return (
    <span className={styles.clock} data-phase={s?.phase}>
      <span className={styles.dot} aria-hidden="true" />
      {s ? sessionClock(s.phase, s.nextChange, now) : MISSING}
      {wait && <span className={styles.wait}>in {wait}</span>}
    </span>
  )
}

/** The selected paper account's P&L today, as the engine reports it. */
function YourDay() {
  const account = useSelectedAccount()
  const pnl = account?.dayPnl
  return (
    <span className={styles.day}>
      <span className={styles.label}>Your day</span>
      <span className={styles.dayValue} data-sign={pnl === undefined ? 0 : Math.sign(pnl)}>
        {pnl === undefined ? MISSING : `${arrow(pnl)} ${formatMoneyChange(pnl)}`.trim()}
      </span>
    </span>
  )
}

export function Pulse() {
  const markets = useRequest('pulse-markets', fetchMarkets, MARKETS_MS)
  return (
    <section className={styles.pulse} aria-label="Market pulse">
      <SessionClock />
      <div className={styles.indices}>{INDICES.map((s) => <Index key={s} symbol={s} />)}</div>
      <BreadthBar breadth={markets.data?.breadth} universe={markets.data?.universe} />
      <span className={styles.spacer} />
      <YourDay />
    </section>
  )
}
