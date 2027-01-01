// UI-SPEC 7.4 Symbol: the Terminal's chart and header with Add to watchlist, Buy and Sell, and at its side the
// market depth over key stats and announcements.

import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { DepthLadder } from '../components/DepthLadder.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { useSelectedAccount } from '../data/accounts.ts'
import { ApiError } from '../data/api.ts'
import type { NewsItem, Page, Side, Stats } from '../data/contract.ts'
import { useTopics, useValue } from '../data/live.ts'
import { useRequest } from '../data/useRequest.ts'
import { fetchNews, fetchStats } from '../data/trading.ts'
import { loadWatchlists, MAX_SYMBOLS, saveWatchlists, watchlists } from '../data/watchlists.ts'
import { formatMoneyCompact, formatPrice, formatShare, formatVolume, MISSING } from '../format.ts'
import side from '../overview/SidePanel.module.css'
import { INDICES } from '../shell/Indicators.tsx'
import { ChartPanel } from '../terminal/ChartPanel.tsx'
import { NewsList } from '../trading/NewsList.tsx'
import styles from './SymbolPage.module.css'

const STATS_REFRESH_MS = 15_000

function Actions({ symbol }: { symbol: string }) {
  const navigate = useNavigate()
  const lists = useValue(watchlists)

  useEffect(() => {
    if (lists) return
    loadWatchlists().catch(() => toast('Could not load your watchlists.', 'error'))
  }, [lists])

  const first = lists?.[0]
  const listed = first?.symbols.includes(symbol) ?? false

  function add() {
    if (!lists || !first) return
    if (first.symbols.length >= MAX_SYMBOLS) return toast(`${first.name} already has ${MAX_SYMBOLS} symbols.`, 'error')
    void saveWatchlists(lists.map((l, i) => (i === 0 ? { ...l, symbols: [...l.symbols, symbol] } : l))).catch((e: unknown) =>
      toast(e instanceof ApiError ? e.message : 'Could not save the watchlist.', 'error'),
    )
  }
  const trade = (side: Side) => navigate(`/cockpit?s=${encodeURIComponent(symbol)}`, { state: { side } })

  return (
    <div className={styles.actions}>
      <Button variant="secondary" size={28} disabled={!first || listed} onClick={add}>
        {listed ? 'In watchlist' : 'Add to watchlist'}
      </Button>
      {/* Indices are not traded. */}
      {!INDICES.includes(symbol) && (
        <>
          <Button variant="buy" size={28} onClick={() => trade('buy')}>Buy</Button>
          <Button variant="sell" size={28} onClick={() => trade('sell')}>Sell</Button>
        </>
      )}
    </div>
  )
}

const price = (n: number | undefined) => (n === undefined ? MISSING : formatPrice(n))
const volume = (n: number | undefined) => (n === undefined ? MISSING : formatVolume(n))
const hasStats = (s: Stats) => Object.entries(s).some(([key, value]) => key !== 'symbol' && value !== undefined)

function KeyStats({ stats: s }: { stats: Stats }) {
  const rows: [string, string][] = [
    ['Open', price(s.open)],
    ['High', price(s.high)],
    ['Low', price(s.low)],
    ['Previous close', price(s.prevClose)],
    ['52-week high', price(s.week52High)],
    ['52-week low', price(s.week52Low)],
    ['Volume', volume(s.volume)],
    ['20-day average volume', volume(s.avgVolume20d)],
    ['Delivery', s.deliveryPct === undefined ? MISSING : formatShare(s.deliveryPct / 100, 2)],
    ['Upper circuit', price(s.upperCircuit)],
    ['Lower circuit', price(s.lowerCircuit)],
  ]
  if (s.marketCap !== undefined) rows.push(['Market cap', formatMoneyCompact(s.marketCap)])
  return (
    <dl className={`${side.facts} ${styles.stats}`}>
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  )
}

function Announcements({ symbol }: { symbol: string }) {
  const first = useRequest(symbol, () => fetchNews(symbol))
  const [later, setLater] = useState<Page<NewsItem>>()
  const [busy, setBusy] = useState(false)

  function loadMore(cursor: string) {
    setBusy(true)
    fetchNews(symbol, cursor)
      .then((page) => setLater((l) => ({ items: [...(l?.items ?? []), ...page.items], next: page.next })))
      .catch(() => toast('Could not load more announcements.', 'error'))
      .finally(() => setBusy(false))
  }

  const next = later ? later.next : first.data?.next
  return (
    <section aria-label="Announcements">
      {first.failed ? (
        <ErrorState message="Could not load the announcements." onRetry={first.retry} />
      ) : !first.data ? (
        <Skeleton />
      ) : (
        <>
          <NewsList items={[...first.data.items, ...(later?.items ?? [])]} empty={`No announcements for ${symbol}.`} />
          {next && <Button variant="secondary" size={28} disabled={busy} onClick={() => loadMore(next)}>Load more</Button>}
        </>
      )}
    </section>
  )
}

const TABS = [{ value: 'stats', label: 'Key stats' }, { value: 'news', label: 'Announcements' }] as const

function SymbolBody({ symbol }: { symbol: string }) {
  const account = useSelectedAccount()
  const stats = useRequest(symbol, () => fetchStats(symbol), STATS_REFRESH_MS)
  const unknown = stats.error instanceof ApiError && stats.error.code === 'unknown_symbol'
  // The rest of the page waits for the first answer, so an unknown symbol asks the engine nothing more.
  const [known, setKnown] = useState(false)
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('stats')
  if (!known && !unknown && (stats.data !== undefined || stats.failed)) setKnown(true)
  useTopics(known ? [`quote:${symbol}`, `depth:${symbol}`] : [])

  if (unknown) {
    return (
      <div className={styles.missing}>
        <h1>No such symbol</h1>
        <p>PolarBear has no symbol called {symbol}. Use search to find one.</p>
        <Link to="/markets" className={styles.link}>Go to Markets</Link>
      </div>
    )
  }
  if (!known) return <Skeleton rows={6} />

  return (
    <div className={screen.screen}>
      <div className={screen.columns} data-side="">
        <div className={`${screen.panel} ${styles.chart}`}>
          <ChartPanel symbol={symbol} accountId={account?.id} toolbarExtra={<Actions symbol={symbol} />} />
        </div>
        <div className={screen.detail}>
          <section className={screen.panel} aria-label="Market depth">
            <h2 className={styles.title}>Market depth</h2>
            <DepthLadder symbol={symbol} />
          </section>
          <section className={screen.panel} aria-label="About this symbol">
            <div className={screen.panelHead}><Tabs label="About this symbol" tabs={TABS} value={tab} onChange={setTab} /></div>
            <div key={tab} className={screen.scroll} tabIndex={0}>
              {tab === 'news' ? (
                <Announcements symbol={symbol} />
              ) : stats.failed ? (
                <ErrorState message="Could not load the key stats." onRetry={stats.retry} />
              ) : !stats.data ? (
                <Skeleton rows={6} />
              ) : hasStats(stats.data) ? (
                <KeyStats stats={stats.data} />
              ) : (
                <p className={styles.quiet}>No key stats for {symbol} yet.</p>
              )}
              {!INDICES.includes(symbol) && tab === 'stats' && (
                <nav aria-label="More about this" className={side.links}>
                  <Link to={`/predictions/${encodeURIComponent(symbol)}`}>AI analysis of {symbol}<ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" /></Link>
                </nav>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export function SymbolPage() {
  const symbol = (useParams().symbol ?? '').toUpperCase()
  return <SymbolBody key={symbol} symbol={symbol} />
}
