// UI-SPEC 7.3 Markets: the NIFTY 50's day in the hero, then index cards, the sector heatmap, breadth and the
// top lists, all from `GET /v0/markets` every 15 s. Index values follow the live `indices` topic the Shell holds.

import { ChevronRight } from 'lucide-react'
import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { Bar, Breadth, Markets as MarketsData, Mover, Quote } from '../data/contract.ts'
import { quotes, useQuote, useQuotesOf } from '../data/live.ts'
import { useRequest } from '../data/useRequest.ts'
import { fetchMarkets } from '../data/trading.ts'
import { arrow, formatChange, formatMoneyCompact, formatPercent, formatPrice, formatQty, MISSING } from '../format.ts'
import { changePct, INDICES } from '../shell/Indicators.tsx'
import { fetchIntraday, linePoints, type HeatTile } from './markets.ts'
import styles from './Markets.module.css'

const Heatmap = lazy(() => import('./Heatmap.tsx'))

const REFRESH_MS = 15_000
// 5-minute bars change slowly; the card's value and change are live anyway.
const LINE_REFRESH_MS = 60_000
const TOP_ROWS = 10
const LINE_BOX = { width: 100, height: 40 }

const loadIntraday = () => fetchIntraday(INDICES)

type PanelProps = {
  title: string
  aside?: ReactNode
  failed: boolean
  onRetry: () => void
  empty?: string | false
  /** Left out while the data is loading. */
  children?: ReactNode
}

function Panel({ title, aside, failed, onRetry, empty, children }: PanelProps) {
  return (
    <section className={styles.panel} aria-label={title}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{title}</h2>
        {aside}
      </div>
      {failed ? (
        <ErrorState message={`Could not load ${title.toLowerCase()}.`} onRetry={onRetry} />
      ) : children === undefined ? (
        <Skeleton />
      ) : empty ? (
        <p className={table.empty}>{empty}</p>
      ) : (
        children
      )}
    </section>
  )
}

function IndexCard({ symbol, q, bars }: { symbol: string; q: Quote | undefined; bars: Bar[] }) {
  const pct = q && changePct(q.ltp, q.prevClose)
  const sign = pct === undefined ? 0 : Math.sign(pct)
  return (
    <Link to={`/symbol/${encodeURIComponent(symbol)}`} className={styles.card}>
      <span className={styles.cardName}>{symbol}</span>
      <span className={styles.cardValue} data-delayed={q?.delayed ?? false}>{q ? formatPrice(q.ltp) : MISSING}</span>
      <span className={styles.cardChange} data-sign={sign}>
        {q && pct !== undefined ? `${arrow(pct)} ${formatChange(q.ltp - q.prevClose)} (${formatPercent(pct)})` : MISSING}
      </span>
      {bars.length > 0 ? (
        <svg className={styles.line} data-sign={sign} viewBox={`0 0 ${LINE_BOX.width} ${LINE_BOX.height}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={linePoints(bars.map((b) => b.c), LINE_BOX.width, LINE_BOX.height)} />
        </svg>
      ) : (
        <span className={styles.noLine}>No intraday prices yet.</span>
      )}
    </Link>
  )
}

function IndexCards({ snapshot, lines }: { snapshot: Quote[]; lines: Record<string, Bar[]> }) {
  useQuotesOf(INDICES)
  const shown = INDICES.map((symbol) => ({ symbol, q: quotes.get(symbol) ?? snapshot.find((i) => i.symbol === symbol) }))
  if (shown.every(({ q }) => !q)) return <p className={table.empty}>No index prices yet.</p>
  return (
    <div className={styles.cards}>
      {shown.map(({ symbol, q }) => <IndexCard key={symbol} symbol={symbol} q={q} bars={lines[symbol] ?? []} />)}
    </div>
  )
}

function BreadthView({ breadth: b }: { breadth: Breadth }) {
  return (
    <div className={styles.breadth}>
      <div className={styles.breadthBar} aria-hidden="true">
        <span data-kind="up" style={{ flexGrow: b.advances }} />
        <span data-kind="flat" style={{ flexGrow: b.unchanged }} />
        <span data-kind="down" style={{ flexGrow: b.declines }} />
      </div>
      <dl className={styles.counts}>
        <div><dt>Advances</dt><dd data-kind="up">{formatQty(b.advances)}</dd></div>
        <div><dt>Declines</dt><dd data-kind="down">{formatQty(b.declines)}</dd></div>
        <div><dt>Unchanged</dt><dd>{formatQty(b.unchanged)}</dd></div>
        <div><dt>52-week highs</dt><dd>{formatQty(b.week52Highs)}</dd></div>
        <div><dt>52-week lows</dt><dd>{formatQty(b.week52Lows)}</dd></div>
      </dl>
    </div>
  )
}

function MoverTable({ label, rows }: { label: string; rows: Mover[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label={label}>
        <thead>
          <tr>
            <th>Symbol</th>
            <th className={table.num}>LTP</th>
            <th className={table.num}>Change %</th>
            <th className={table.num}>Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, TOP_ROWS).map((m) => (
            <tr key={m.symbol}>
              <td><Link to={`/symbol/${encodeURIComponent(m.symbol)}`} className={styles.symbol}>{m.symbol}</Link></td>
              <td className={table.num}>{formatPrice(m.ltp)}</td>
              <td className={table.num} data-sign={Math.sign(m.changePct)}>{`${arrow(m.changePct)} ${formatPercent(m.changePct)}`}</td>
              <td className={table.num}>{formatMoneyCompact(m.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const HEADLINE = INDICES[0]

/** The page's one number: how the NIFTY 50 stands today, live, with the breadth under it. */
function MarketsHero({ data }: { data: MarketsData | undefined }) {
  const q = useQuote(HEADLINE) ?? data?.indices.find((i) => i.symbol === HEADLINE)
  const pct = q && changePct(q.ltp, q.prevClose)
  const b = data?.breadth
  return (
    <Hero
      label="Markets"
      title="Markets"
      figure={q && pct !== undefined && <HeroFigure value={formatPercent(pct)} sign={Math.sign(pct)} words={`${HEADLINE} today, at ${formatPrice(q.ltp)}`} />}
      lede={
        data && b && b.advances + b.declines + b.unchanged > 0
          ? `${formatQty(b.advances)} rising, ${formatQty(b.declines)} falling and ${formatQty(b.unchanged)} unchanged across the ${formatQty(data.universe)} symbols streaming now.`
          : 'Indices, sectors and the day\'s biggest moves on NSE.'
      }
    />
  )
}

export function Markets() {
  const markets = useRequest('markets', fetchMarkets, REFRESH_MS)
  const intraday = useRequest('intraday', loadIntraday, LINE_REFRESH_MS)
  const navigate = useNavigate()
  const [zoomed, setZoomed] = useState<string>()
  const data = markets.data
  const failed = markets.failed
  const sector = data?.sectors.find((s) => s.sector === zoomed)

  const tiles = useMemo<HeatTile[]>(
    () =>
      sector
        ? sector.stocks.map((m) => ({ name: m.symbol, value: m.value, changePct: m.changePct }))
        : (data?.sectors ?? []).map((s) => ({ name: s.sector, value: s.value, changePct: s.changePct })),
    [data, sector],
  )
  const onPick = useCallback(
    (name: string) => (sector ? navigate(`/symbol/${encodeURIComponent(name)}`) : setZoomed(name)),
    [sector, navigate],
  )

  const movers = (title: string, rows: Mover[] | undefined, empty: string) => (
    <Panel title={title} failed={failed} onRetry={markets.retry} empty={rows?.length === 0 && empty}>
      {rows && <MoverTable label={title} rows={rows} />}
    </Panel>
  )

  return (
    <div className={styles.page}>
      <MarketsHero data={data} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <Panel
            title="Indices"
            failed={failed || intraday.failed}
            onRetry={() => {
              if (failed) markets.retry()
              if (intraday.failed) intraday.retry()
            }}
          >
            {data && intraday.data && <IndexCards snapshot={data.indices} lines={intraday.data} />}
          </Panel>
          <Panel
            title="Sectors"
            failed={failed}
            onRetry={markets.retry}
            empty={tiles.length === 0 && (sector ? 'No stocks for this sector yet.' : 'No sector figures yet.')}
            aside={
              sector ? (
                <nav aria-label="Heatmap level" className={styles.crumbs}>
                  <button type="button" className={styles.crumb} onClick={() => setZoomed(undefined)}>All sectors</button>
                  <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{sector.sector}</span>
                </nav>
              ) : (
                data && <span className={styles.hint}>Pick a sector to see its stocks.</span>
              )
            }
          >
            {data && (
              <Suspense fallback={<div className={styles.heatmap} />}>
                <Heatmap
                  tiles={tiles}
                  label={sector ? `${sector.sector} stocks by traded value, coloured by change` : 'Sectors by traded value, coloured by change'}
                  onPick={onPick}
                />
              </Suspense>
            )}
          </Panel>
        </div>
        <div className={styles.side}>
          <Panel
            title="Breadth"
            failed={failed}
            onRetry={markets.retry}
            empty={data && data.breadth.advances + data.breadth.declines + data.breadth.unchanged === 0 && 'No breadth figures yet.'}
          >
            {data && <BreadthView breadth={data.breadth} />}
          </Panel>
          {movers('Top gainers', data?.gainers, 'No gainers yet.')}
          {movers('Top losers', data?.losers, 'No losers yet.')}
          {movers('Most active by value', data?.mostActive, 'No trades yet.')}
        </div>
      </div>
    </div>
  )
}
