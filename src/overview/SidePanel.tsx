// Beside the trades, one of three things at a time: why the account holds the chosen stock, its news, or the market's
// alerts. The reasons say only what the engine recorded about this stock and this account.

import { ArrowRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Tabs } from '../components/Tabs.tsx'
import type { EdgeDay } from '../data/contract.ts'
import { fetchAlertPage } from '../data/models.ts'
import { fetchNews } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatDate, formatMoney, formatMoneyChange, formatPrice, formatQty, formatRupees, formatShare, formatTime } from '../format.ts'
import { sectorName } from '../predictions/describe.ts'
import { slippage, type Book, type Held, type Sent } from './books.ts'
import { useCash } from './parts.tsx'
import styles from './SidePanel.module.css'

const FEED_MS = 60_000
const NEWS_SHOWN = 12
const ALERTS_SHOWN = 30
const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const
const TABS = [{ value: 'insight', label: 'Insight' }, { value: 'news', label: 'News' }, { value: 'alerts', label: 'Alerts' }] as const

export const INDEX = 'NIFTY 50'

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return <div><dt>{label}</dt><dd>{children}</dd>{note && <dd className={styles.note}>{note}</dd>}</div>
}

type InsightProps = { book: Book; symbol: string; held?: Held; sent?: Sent; edge?: EdgeDay; note?: string; past?: string }

function Insight({ book, symbol, held, sent, edge, note, past }: InsightProps) {
  const cash = useCash()
  const list = held ? (held.qty > 0 ? 'buy' : 'sell') : sent?.side
  // A past day's order was ranked on that day's list, so today's list never explains it.
  const rank = past || !list ? -1 : (edge?.call?.[list].findIndex((p) => p.symbol === symbol) ?? -1)
  const pick = list && rank >= 0 ? edge?.call?.[list][rank] : undefined
  const place = sent?.rank ?? (rank >= 0 ? rank + 1 : undefined)
  const chance = sent?.chance ?? pick?.chance
  const sector = sectorName(sent?.sector ?? pick?.sector)
  const paid = held && slippage(held, sent)
  const heading = held ? `Holding ${symbol} ${held.qty > 0 ? 'long' : 'short'}` : sent ? `${sent.side === 'buy' ? 'Bought' : 'Sold short'} ${symbol}` : 'Waiting for the next trade'
  const line = held
    ? `${held.pnl === 0 ? 'Level so far' : `${held.pnl > 0 ? 'In profit' : 'In loss'} by ${cash(Math.abs(held.pnl), formatMoney)}`}. It closes at the end of the day, or earlier if the account reaches its daily loss limit.`
    : sent && past
      ? `${past}. Status: ${sent.status.toLowerCase()}${sent.net === undefined ? '' : `, ${cash(sent.net, formatMoneyChange)} after charges`}.`
      : sent
        ? `Status: ${sent.status.toLowerCase()}.`
        : book.group === 'trader'
          ? 'This portfolio holds nothing now. Open the AI Trader to see its plan and its reasons.'
          : 'The Morning Edge ranks the market before the open and sends its orders at 09:06 on trading days.'
  return (
    <div className={styles.insight}>
      <h2>{heading}</h2>
      <p>{line}</p>
      {(held || sent) && (
        <dl className={styles.facts}>
          {place !== undefined && <Fact label="Rank" note={`on ${past ? "that day's" : "today's"} ${list === 'buy' ? 'buy' : 'short'} list`}>{formatQty(place)}</Fact>}
          {chance !== undefined && <Fact label="Probability" note="to beat the market">{formatShare(chance)}</Fact>}
          {sent && <Fact label="Planned price">{formatPrice(sent.planned)}</Fact>}
          {held && <Fact label="Actual entry" note={paid === undefined ? undefined : Math.abs(paid) < 0.005 ? 'as planned' : `${Math.abs(paid).toFixed(2)}% ${paid > 0 ? 'worse' : 'better'}`}>{formatPrice(held.entry)}</Fact>}
          {held && <Fact label="Position value">{cash(Math.abs(held.qty) * held.last, (n) => formatRupees(Math.round(n / 100) * 100))}</Fact>}
          {sector && <Fact label="Sector">{sector}</Fact>}
        </dl>
      )}
      {note && <section aria-label="AI note" className={styles.aiNote}><h3>AI note for the day</h3><p>{note}</p></section>}
      <nav aria-label="More about this" className={styles.links}>
        {symbol !== INDEX && <Link to={`/predictions/${encodeURIComponent(symbol)}`}>Full analysis of {symbol}<ArrowRight {...ICON} /></Link>}
        {book.group !== 'live' && <Link to={book.group === 'trader' ? '/live-trading' : '/predictions/in-action'}>{book.group === 'trader' ? 'Open the AI Trader' : 'Open the AI agents'}<ArrowRight {...ICON} /></Link>}
      </nav>
    </div>
  )
}

/** Only a web address becomes a link; the engine passes on whatever the source gave. */
const isWeb = (url: string) => /^https?:\/\//i.test(url)

export function News({ symbol }: { symbol: string }) {
  const news = useRequest(symbol === INDEX ? undefined : `overview-news|${symbol}`, () => fetchNews(symbol), FEED_MS)
  if (symbol === INDEX) return <p className={styles.empty}>Choose a stock to read its news.</p>
  if (news.failed) return <p className={styles.empty}>The news could not be loaded.</p>
  if (!news.data) return <p className={styles.empty}>Loading the news.</p>
  if (news.data.items.length === 0) return <p className={styles.empty}>No recent news on {symbol}.</p>
  return (
    <ol className={styles.list} aria-label={`News on ${symbol}`}>
      {news.data.items.slice(0, NEWS_SHOWN).map((n) => (
        <li key={n.id}>
          {isWeb(n.url) ? <a href={n.url} target="_blank" rel="noopener noreferrer">{n.headline}</a> : <span>{n.headline}</span>}
          <small>{formatDate(n.t)}, {formatTime(n.t).slice(0, 5)}</small>
        </li>
      ))}
    </ol>
  )
}

function Alerts({ held, onSymbol }: { held: ReadonlySet<string>; onSymbol: (symbol: string) => void }) {
  const [mine, setMine] = useState(false)
  const page = useRequest('overview-alerts', () => fetchAlertPage(null), FEED_MS)
  const all = [...(page.data?.items ?? [])].sort((a, b) => b.t - a.t)
  const items = all.filter((a) => !mine || held.has(a.symbol)).slice(0, ALERTS_SHOWN)
  return (
    <>
      <label className={styles.mine}><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only stocks this account holds</label>
      {items.length === 0 ? (
        <p className={styles.empty}>{page.failed ? 'The alerts could not be loaded.' : page.data === undefined ? 'Loading the alerts.' : mine && all.length > 0 ? 'No alerts today on the stocks it holds.' : 'No alerts yet today.'}</p>
      ) : (
        <ol className={styles.list} aria-label="Market alerts">
          {items.map((a) => (
            <li key={`${a.symbol}-${a.t}-${a.kind}`}>
              <button type="button" onClick={() => onSymbol(a.symbol)}>{a.symbol}</button>
              <small>{formatTime(a.t).slice(0, 5)}</small>
              <span>{a.text}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export function SidePanel({ onSymbol, ...insight }: InsightProps & { onSymbol: (symbol: string) => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('insight')
  return (
    <aside aria-label="AI insight" className={styles.side}>
      <div className={styles.head}><Tabs label="Insight, news and alerts" tabs={TABS} value={tab} onChange={setTab} /></div>
      <div className={styles.body}>
        {tab === 'insight' ? <Insight {...insight} /> : tab === 'news' ? <News symbol={insight.symbol} /> : <Alerts held={new Set(insight.book.held.map((p) => p.symbol))} onSymbol={onSymbol} />}
      </div>
    </aside>
  )
}
