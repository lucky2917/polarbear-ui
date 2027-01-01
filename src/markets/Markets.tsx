// UI-SPEC 7.3 Markets: the NIFTY 50's day and the breadth in the head, the sector map on the left, and on the right the
// chart of the chosen symbol over the day's top lists, all from `GET /v0/markets` every 15 s. Index values follow the
// live `indices` topic the Shell holds.

import { ArrowRight, ChevronRight } from 'lucide-react'
import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { Breadth, Markets as MarketsData, Mover } from '../data/contract.ts'
import { quotes, useQuotesOf } from '../data/live.ts'
import { fetchMarkets } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatMoneyCompact, formatPercent, formatPrice, formatQty, MISSING } from '../format.ts'
import { PriceChart } from '../overview/PriceChart.tsx'
import { changePct, INDICES } from '../shell/Indicators.tsx'
import type { HeatTile } from './markets.ts'
import styles from './Markets.module.css'

const Heatmap = lazy(() => import('./Heatmap.tsx'))

const REFRESH_MS = 15_000
const ROWS = `${table.table} ${screen.table}`
const HEADLINE = INDICES[0]

const VIEWS = [{ value: 'map', label: 'Map' }, { value: 'list', label: 'List' }] as const
const LISTS = [
  { value: 'gainers', label: 'Gainers', empty: 'No gainers yet.' },
  { value: 'losers', label: 'Losers', empty: 'No losers yet.' },
  { value: 'mostActive', label: 'Most active', empty: 'No trades yet.' },
  { value: 'breadth', label: 'Breadth', empty: 'No breadth figures yet.' },
] as const
type List = (typeof LISTS)[number]['value']

const moved = (b: Breadth) => b.advances + b.declines + b.unchanged
const change = (pct: number) => `${arrow(pct)} ${formatPercent(pct)}`

function BreadthBar({ breadth: b }: { breadth: Breadth }) {
  return (
    <div className={styles.breadthBar} aria-hidden="true">
      <span data-kind="up" style={{ flexGrow: b.advances }} />
      <span data-kind="flat" style={{ flexGrow: b.unchanged }} />
      <span data-kind="down" style={{ flexGrow: b.declines }} />
    </div>
  )
}

function BreadthView({ breadth: b, universe }: { breadth: Breadth; universe: number }) {
  return (
    <div className={styles.breadth}>
      <p>{formatQty(b.advances)} rising, {formatQty(b.declines)} falling and {formatQty(b.unchanged)} unchanged across the {formatQty(universe)} symbols streaming now.</p>
      <BreadthBar breadth={b} />
      <dl className={styles.counts}>
        <div><dt>Advances</dt><dd data-sign="1">{formatQty(b.advances)}</dd></div>
        <div><dt>Declines</dt><dd data-sign="-1">{formatQty(b.declines)}</dd></div>
        <div><dt>Unchanged</dt><dd>{formatQty(b.unchanged)}</dd></div>
        <div><dt>52-week highs</dt><dd>{formatQty(b.week52Highs)}</dd></div>
        <div><dt>52-week lows</dt><dd>{formatQty(b.week52Lows)}</dd></div>
      </dl>
    </div>
  )
}

type RowsProps = { label: string; rows: Mover[]; chosen: string; onPick: (symbol: string) => void }

function MoverTable({ label, rows, chosen, onPick }: RowsProps) {
  return (
    <table className={ROWS} aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Symbol</th>
          <th scope="col" className={table.num}>Price</th>
          <th scope="col" className={table.num}>Change</th>
          <th scope="col" className={table.num} data-hide="phone">Traded</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((m) => (
          <tr key={m.symbol} aria-selected={m.symbol === chosen} onClick={() => onPick(m.symbol)}>
            <td><button type="button" className={screen.pick}>{m.symbol}</button></td>
            <td className={table.num}>{formatPrice(m.ltp)}</td>
            <td className={table.num} data-sign={Math.sign(m.changePct)}>{change(m.changePct)}</td>
            <td className={table.num} data-hide="phone">{formatMoneyCompact(m.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SectorTable({ sectors, onPick }: { sectors: MarketsData['sectors']; onPick: (sector: string) => void }) {
  return (
    <table className={ROWS} aria-label="Sectors">
      <thead>
        <tr>
          <th scope="col">Sector</th>
          <th scope="col" className={table.num} data-hide="phone">Stocks</th>
          <th scope="col" className={table.num}>Change</th>
          <th scope="col" className={table.num}>Traded</th>
        </tr>
      </thead>
      <tbody>
        {[...sectors].sort((a, b) => b.changePct - a.changePct).map((s) => (
          <tr key={s.sector} onClick={() => onPick(s.sector)}>
            <td><button type="button" className={screen.pick}>{s.sector}</button></td>
            <td className={table.num} data-hide="phone">{formatQty(s.stocks.length)}</td>
            <td className={table.num} data-sign={Math.sign(s.changePct)}>{change(s.changePct)}</td>
            <td className={table.num}>{formatMoneyCompact(s.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The NIFTY 50's day as the page's number, then the other indices, each of which opens its chart, and the breadth. */
function MarketsHero({ data, onPick }: { data: MarketsData | undefined; onPick: (symbol: string) => void }) {
  useQuotesOf(INDICES)
  const read = (symbol: string) => {
    const q = quotes.get(symbol) ?? data?.indices.find((i) => i.symbol === symbol)
    return { q, pct: q && changePct(q.ltp, q.prevClose) }
  }
  const { q, pct } = read(HEADLINE)
  const b = data?.breadth
  return (
    <Hero
      label="Markets"
      title="Markets"
      figure={
        <HeroFigure
          value={pct === undefined ? MISSING : formatPercent(pct)}
          sign={pct === undefined ? undefined : Math.sign(pct)}
          words={<button type="button" className={styles.index} onClick={() => onPick(HEADLINE)}>{q ? `${HEADLINE} at ${formatPrice(q.ltp)}` : HEADLINE}</button>}
        />
      }
      figures={
        <>
          {INDICES.slice(1).map((symbol) => {
            const { q: index, pct: move } = read(symbol)
            return (
              <Figure key={symbol} label={symbol} note={<button type="button" className={styles.index} onClick={() => onPick(symbol)}>{index ? formatPrice(index.ltp) : 'no price yet'}</button>} tone={move === undefined ? undefined : Math.sign(move)}>
                {move === undefined ? MISSING : formatPercent(move)}
              </Figure>
            )
          })}
          <Figure label="Rising and falling" note={b && moved(b) > 0 ? <BreadthBar breadth={b} /> : 'no figures yet'}>
            {b && moved(b) > 0 ? `${formatQty(b.advances)} / ${formatQty(b.declines)}` : MISSING}
          </Figure>
        </>
      }
      lede="The day on NSE: where the money went by sector, and the biggest moves. Choose any symbol to see its chart."
    />
  )
}

export function Markets() {
  const markets = useRequest('markets', fetchMarkets, REFRESH_MS)
  const [symbol, setSymbol] = useState(HEADLINE)
  const [zoomed, setZoomed] = useState<string>()
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('map')
  const [list, setList] = useState<List>('gainers')
  const { data, failed } = markets
  const sector = data?.sectors.find((s) => s.sector === zoomed)
  const inSector = sector !== undefined

  const tiles = useMemo<HeatTile[]>(
    () =>
      sector
        ? sector.stocks.map((m) => ({ name: m.symbol, value: m.value, changePct: m.changePct }))
        : (data?.sectors ?? []).map((s) => ({ name: s.sector, value: s.value, changePct: s.changePct })),
    [data, sector],
  )
  const onTile = useCallback((name: string) => (inSector ? setSymbol(name) : setZoomed(name)), [inSector])

  const shown = LISTS.find((l) => l.value === list)!
  const empty = data && (list === 'breadth' ? moved(data.breadth) === 0 : data[list].length === 0)
  return (
    <div className={screen.screen}>
      <MarketsHero data={data} onPick={setSymbol} />
      <div className={screen.columns} data-detail="">
        <section className={screen.panel} aria-label="Sectors">
          <div className={screen.tools}>
            {sector ? (
              <nav aria-label="Heatmap level" className={styles.crumbs}>
                <button type="button" onClick={() => setZoomed(undefined)}>All sectors</button>
                <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
                <h2>{sector.sector}</h2>
              </nav>
            ) : (
              <h2 className={styles.title}>Sectors</h2>
            )}
            <span className={screen.count}>{sector ? `${formatQty(sector.stocks.length)} stocks` : 'Size is money traded'}</span>
            <Segmented label="Sectors as" options={VIEWS} value={view} onChange={setView} />
          </div>
          {failed ? (
            <ErrorState message="Could not load the sectors." onRetry={markets.retry} />
          ) : !data ? (
            <Skeleton rows={8} />
          ) : tiles.length === 0 ? (
            <p className={styles.empty}>{sector ? 'No stocks for this sector yet.' : 'No sector figures yet.'}</p>
          ) : view === 'list' ? (
            <div className={screen.body}>
              {sector ? (
                <MoverTable label={`${sector.sector} stocks`} rows={[...sector.stocks].sort((a, b) => b.changePct - a.changePct)} chosen={symbol} onPick={setSymbol} />
              ) : (
                <SectorTable sectors={data.sectors} onPick={setZoomed} />
              )}
            </div>
          ) : (
            <div className={styles.map}>
              <Suspense>
                <Heatmap
                  tiles={tiles}
                  label={sector ? `${sector.sector} stocks by traded value, coloured by change` : 'Sectors by traded value, coloured by change'}
                  onPick={onTile}
                />
              </Suspense>
            </div>
          )}
        </section>
        <div className={screen.detail}>
          <PriceChart symbol={symbol} />
          <section className={screen.panel} aria-label="Top lists">
            <div className={`${screen.panelHead} ${styles.head}`}>
              <Tabs label="Top lists" tabs={LISTS} value={list} onChange={setList} />
              <Link to={`/symbol/${encodeURIComponent(symbol)}`} className={styles.open}>Open {symbol}<ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" /></Link>
            </div>
            <div key={list} className={`${screen.body} ${styles.list}`} tabIndex={0}>
              {failed ? (
                <ErrorState message={`Could not load ${shown.label.toLowerCase()}.`} onRetry={markets.retry} />
              ) : !data ? (
                <Skeleton />
              ) : empty ? (
                <p className={screen.none}>{shown.empty}</p>
              ) : list === 'breadth' ? (
                <BreadthView breadth={data.breadth} universe={data.universe} />
              ) : (
                <MoverTable label={shown.label} rows={data[list]} chosen={symbol} onPick={setSymbol} />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
