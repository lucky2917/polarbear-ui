// The overview's working screen (D-123): one account at a time on one page. Its money first, then every account beside
// the chart, its positions under it, and on the right what the AI holds and why. The owner's brokers come first and are
// marked REAL; the agents' accounts are marked PAPER. Every figure is the engine's or worked out from two of them.

import { ArrowRight, Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { isSenior } from '../agent/describe.ts'
import { Button } from '../components/Button.tsx'
import { Mark } from '../components/Logo.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { AgentConfig, EdgeDay, LiveBroker, LiveBrokerId, LiveStatus } from '../data/contract.ts'
import { useIstDay, useNow } from '../data/live.ts'
import { fetchAlertPage } from '../data/models.ts'
import { fetchAccess, fetchLive } from '../data/platform.ts'
import { fetchAgentAccounts, fetchAgentDay, fetchAgentDays, fetchNews, MAIN_AGENT } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, formatRupees, formatSession, formatShare, formatTime, MISSING, sessionWeekday } from '../format.ts'
import { StopBroker } from '../fyers/StopBroker.tsx'
import { istToday, sectorName } from '../predictions/describe.ts'
import { ALL_LIVE, BROKER_NAMES, journalOrders, liveBooks, orderFor, paperBook, roomLeft, slippage, type Book, type Held, type Sent } from './books.ts'
import { PriceChart } from './PriceChart.tsx'
import styles from './Overview.module.css'

const LIVE_MS = 20_000
const BOARD_MS = 15_000
const JOURNAL_MS = 60_000
const FEED_MS = 60_000
const FEED_SHOWN = 6
const NEWS_SHOWN = 3
const INDEX = 'NIFTY 50'
const ICON = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const GROUPS = [
  { id: 'live', title: 'Live accounts' },
  { id: 'edge', title: 'Morning Edge agents' },
  { id: 'trader', title: 'AI Trader portfolios' },
] as const

/** A failed reading is an answer here, so the page keeps asking: a broker that is slow once must not freeze the day. */
const readLive = () => fetchLive().catch(() => null)

const sign = (n: number | undefined) => (n === undefined ? undefined : Math.sign(n))
const show = (n: number | undefined, format: (n: number) => string) => (n === undefined ? MISSING : format(n))
const sideOf = (held: Held) => (held.qty > 0 ? 'Long' : 'Short')

function Kind({ real }: { real: boolean }) {
  return <span className={styles.kind} data-real={real || undefined}>{real ? 'REAL' : 'PAPER'}</span>
}

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
      {note && <dd className={styles.factNote}>{note}</dd>}
    </div>
  )
}

function Broker({ id, view, onDone }: { id: LiveBrokerId; view: LiveBroker; onDone: () => void }) {
  const name = BROKER_NAMES[id]
  const stopped = view.stopRequested || Boolean(view.today?.stopped)
  return (
    <div className={styles.broker}>
      <span className={styles.dot} data-on={(view.connected && !stopped) || undefined} aria-hidden="true" />
      <span>
        <strong>{name}</strong>
        <small>{stopped ? 'Stopped for today' : view.connected ? 'Connected' : 'Not connected'}</small>
      </span>
      {view.connected && !stopped ? (
        <StopBroker broker={id} name={name} short onDone={onDone} />
      ) : (
        <Link to="/fyers" className={styles.connect} data-quiet={stopped || undefined}>{stopped ? 'Open' : 'Connect'}</Link>
      )}
    </div>
  )
}

type Result = { label: string; pnl?: number }

function Headline({ book, result, live, onLiveDone }: { book: Book; result: Result; live?: LiveStatus | null; onLiveDone: () => void }) {
  const room = roomLeft(book)
  const share = book.lossLimit && room !== undefined ? Math.min(1, room / book.lossLimit) : undefined
  const text = show(result.pnl, formatMoneyChange)
  const [whole, decimals] = result.pnl === undefined ? [text] : [text.slice(0, -3), text.slice(-3)]
  return (
    <header className={styles.headline} aria-label="Overview">
      <div className={styles.money}>
        <h1 className={styles.caption}>{result.label}<Kind real={book.real} /></h1>
        <p className={styles.big} data-sign={sign(result.pnl)}>
          <span>{whole}</span>{decimals && <small>{decimals}</small>}
        </p>
      </div>
      <dl className={styles.facts}>
        <Fact label={book.real ? 'Balance' : 'Capital'}>{show(book.capital, formatRupees)}</Fact>
        <Fact label="Open positions">{formatQty(book.held.length)}</Fact>
        {book.lossLimit !== undefined && (
          <Fact label="Daily loss limit left" note={share !== undefined && <span className={styles.gauge} data-low={share < 0.4 || undefined}><i style={{ width: `${share * 100}%` }} /></span>}>
            {show(room, formatRupees)}
          </Fact>
        )}
      </dl>
      {live && (
        <div className={styles.brokers}>
          <Broker id="fyers" view={live} onDone={onLiveDone} />
          {live.zerodha && <Broker id="zerodha" view={live.zerodha} onDone={onLiveDone} />}
        </div>
      )}
    </header>
  )
}

function Accounts({ books, selected, onSelect }: { books: Book[]; selected: string; onSelect: (id: string) => void }) {
  return (
    <nav aria-label="Accounts" className={styles.accounts}>
      {GROUPS.map(({ id, title }) => {
        const group = books.filter((b) => b.group === id)
        return group.length === 0 ? null : (
          <section key={id} aria-label={title}>
            <h2 className={styles.title}>{title}</h2>
            <ul>
              {group.map((b) => (
                <li key={b.id}>
                  <button type="button" className={styles.account} aria-pressed={b.id === selected} onClick={() => onSelect(b.id)}>
                    <span className={styles.accountName}>{b.name}</span>
                    <Kind real={b.real} />
                    <span className={styles.accountState}>{b.state}</span>
                    <span className={styles.accountPnl} data-sign={sign(b.pnl)}>{show(b.pnl, formatMoneyChange)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </nav>
  )
}

/** Today's filings and big-move warnings, the newest first. */
function Feed() {
  const page = useRequest('overview-alerts', () => fetchAlertPage(null), FEED_MS)
  const items = [...(page.data?.items ?? [])].sort((a, b) => b.t - a.t).slice(0, FEED_SHOWN)
  return (
    <section aria-label="Market alerts" className={styles.feed}>
      <h2 className={styles.title}>Market alerts</h2>
      {items.length === 0 ? (
        <p className={styles.quiet}>{page.failed ? 'The alerts could not be loaded.' : page.data === undefined ? 'Loading the alerts.' : 'No alerts yet today.'}</p>
      ) : (
        <ol>
          {items.map((a) => (
            <li key={`${a.symbol}-${a.t}-${a.kind}`}>
              <time>{formatTime(a.t).slice(0, 5)}</time>
              <Link to={`/symbol/${encodeURIComponent(a.symbol)}`}>{a.symbol}</Link>
              <span>{a.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function Positions({ held, several, selected, onSelect }: { held: Held[]; several: boolean; selected: string; onSelect: (symbol: string) => void }) {
  return (
    <div className={table.wrap}>
      <table className={`${table.table} ${styles.rows}`} aria-label="Open positions">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Side</th>
            {several && <th>Broker</th>}
            <th className={table.num}>Quantity</th>
            <th className={table.num}>Entry</th>
            <th className={table.num}>Last price</th>
            <th className={table.num}>Change</th>
            <th className={table.num}>P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {held.map((p) => {
            const move = p.entry > 0 ? ((p.last - p.entry) / p.entry) * 100 : undefined
            return (
              <tr key={`${p.book}|${p.symbol}`} aria-selected={p.symbol === selected}>
                <td><button type="button" className={styles.pick} onClick={() => onSelect(p.symbol)}>{p.symbol}</button></td>
                <td>{sideOf(p)}</td>
                {several && <td>{p.book}</td>}
                <td className={table.num}>{formatQty(Math.abs(p.qty))}</td>
                <td className={table.num}>{formatPrice(p.entry)}</td>
                <td className={table.num}>{formatPrice(p.last)}</td>
                <td className={table.num}>{show(move, formatPercent)}</td>
                <td className={table.num} data-sign={sign(p.pnl)}>{formatMoneyChange(p.pnl)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Orders({ sent, selected, onSelect }: { sent: Sent[]; selected: string; onSelect: (symbol: string) => void }) {
  const results = sent.some((o) => o.net !== undefined)
  return (
    <div className={table.wrap}>
      <table className={`${table.table} ${styles.rows}`} aria-label="Orders">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Side</th>
            <th className={table.num}>Quantity</th>
            <th className={table.num}>Planned price</th>
            <th>Status</th>
            {results && <th className={table.num}>Net P&amp;L</th>}
          </tr>
        </thead>
        <tbody>
          {sent.map((o, i) => (
            <tr key={`${o.symbol}-${i}`} aria-selected={o.symbol === selected}>
              <td><button type="button" className={styles.pick} onClick={() => onSelect(o.symbol)}>{o.symbol}</button></td>
              <td>{o.side === 'buy' ? 'Buy' : 'Sell short'}</td>
              <td className={table.num}>{formatQty(o.qty)}</td>
              <td className={table.num}>{formatPrice(o.planned)}</td>
              <td className={styles.status}>{o.status}</td>
              {results && <td className={table.num} data-sign={sign(o.net)}>{show(o.net, formatMoneyChange)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type InsightProps = { book: Book; symbol: string; held?: Held; sent?: Sent; edge?: EdgeDay; note?: string; past?: string }

/** What the AI holds and why, said only from what the engine recorded about this stock and this account. */
function Insight({ book, symbol, held, sent, edge, note, past }: InsightProps) {
  const news = useRequest(symbol === INDEX ? undefined : `overview-news|${symbol}`, () => fetchNews(symbol), FEED_MS)
  const list = held ? (held.qty > 0 ? 'buy' : 'sell') : sent?.side
  // A past day's order was ranked on that day's list, so today's list never explains it.
  const rank = past || !list ? -1 : (edge?.call?.[list].findIndex((p) => p.symbol === symbol) ?? -1)
  const pick = list && rank >= 0 ? edge?.call?.[list][rank] : undefined
  const place = sent?.rank ?? (rank >= 0 ? rank + 1 : undefined)
  const chance = sent?.chance ?? pick?.chance
  const sector = sectorName(sent?.sector ?? pick?.sector)
  const paid = held && slippage(held, sent)
  const ahead = held && held.pnl > 0
  const heading = held ? `Holding ${symbol} ${held.qty > 0 ? 'long' : 'short'}` : sent ? `${sent.side === 'buy' ? 'Bought' : 'Sold short'} ${symbol}` : 'Waiting for the next trade'
  const line = held
    ? `The position is ${held.pnl === 0 ? 'level' : ahead ? 'in profit' : 'in loss'} by ${formatMoney(Math.abs(held.pnl))}. It closes at the end of the day, or earlier if the account reaches its daily loss limit.`
    : sent && past
      ? `${past}. Status: ${sent.status.toLowerCase()}${sent.net === undefined ? '' : `, ${formatMoneyChange(sent.net)} after charges`}.`
      : sent
        ? `Status: ${sent.status.toLowerCase()}.`
        : book.group === 'trader'
          ? 'This portfolio holds nothing now. Open the AI Trader to see its plan and its reasons.'
          : 'The Morning Edge ranks the market before the open and sends its orders at 09:06 on trading days.'
  return (
    <aside aria-label="AI insight" className={styles.insight}>
      <Mark size={76} state={held ? 'idle' : 'waiting'} />
      <h2 className={styles.say}>{heading}</h2>
      <p className={styles.sayLine}>{line}</p>
      {(held || sent) && (
        <dl className={styles.why}>
          {place !== undefined && <div><dt>Why</dt><dd>Ranked {formatQty(place)} on {past ? "that day's" : "today's"} {list === 'buy' ? 'buy' : 'short'} list</dd></div>}
          {chance !== undefined && <div><dt>Probability</dt><dd>{formatShare(chance)} to beat the market that day</dd></div>}
          {sector && <div><dt>Sector</dt><dd>{sector}</dd></div>}
          {sent && <div><dt>Planned price</dt><dd>{formatPrice(sent.planned)}</dd></div>}
          {held && <div><dt>Actual entry</dt><dd>{formatPrice(held.entry)}{paid !== undefined && <small>{Math.abs(paid) < 0.005 ? 'as planned' : `${Math.abs(paid).toFixed(2)}% ${paid > 0 ? 'worse' : 'better'} than planned`}</small>}</dd></div>}
          {held && <div><dt>Position size</dt><dd>{formatRupees(Math.round((Math.abs(held.qty) * held.last) / 100) * 100)}</dd></div>}
        </dl>
      )}
      {note && <section aria-label="AI note" className={styles.note}><h3>AI note for the day</h3><p>{note}</p></section>}
      {symbol !== INDEX && (
        <section aria-label="Latest news" className={styles.news}>
          <h3>Latest on {symbol}</h3>
          {!news.data?.items.length ? <p className={styles.quiet}>{news.data ? 'No recent news.' : news.failed ? 'The news could not be loaded.' : 'Loading the news.'}</p> : (
            <ul>
              {news.data.items.slice(0, NEWS_SHOWN).map((n) => <li key={n.id}><span>{n.headline}</span></li>)}
            </ul>
          )}
        </section>
      )}
      {book.group !== 'live' && <Link to={book.group === 'trader' ? '/live-trading' : '/predictions/in-action'} className={styles.more}>{book.group === 'trader' ? 'Open the AI Trader' : 'Open the AI agents'}<ArrowRight {...ICON} /></Link>}
      {symbol !== INDEX && <Link to={`/predictions/${encodeURIComponent(symbol)}`} className={styles.more}>Full analysis of {symbol}<ArrowRight {...ICON} /></Link>}
    </aside>
  )
}

const TABS = [{ value: 'positions', label: 'Positions' }, { value: 'orders', label: 'Orders' }] as const

export function Overview({ agents, editable, edge }: { agents: AgentConfig[]; editable: boolean; edge?: EdgeDay }) {
  const today = istToday(useIstDay())
  const now = useNow()
  const owner = useRequest('access', fetchAccess).data?.analytics ?? false
  const live = useRequest(owner ? 'overview-live' : undefined, readLive, LIVE_MS)
  const board = useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS).data
  const accounts = board?.state === 'ready' ? board.accounts : undefined
  const [picked, setPicked] = useState<string>()
  const [chosen, setChosen] = useState<{ book: string; symbol: string }>()
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>()
  const [exporting, setExporting] = useState(false)

  const real = live.data ? liveBooks(live.data) : []
  const paper = agents.map((a) => paperBook(a, accounts?.items.find((x) => x.agentId === a.id), accounts?.asOfT ?? now))
  const books = [...real, ...paper]
  const reporting = real.find((b) => b.pnl !== undefined)
  const book = books.find((b) => b.id === picked) ?? reporting ?? paper.find((b) => b.id === MAIN_AGENT) ?? paper[0]

  const journaled = book && !book.real && !isSenior(book.id) ? book.id : undefined
  const days = useRequest(journaled && `agent-days|${journaled}`, () => fetchAgentDays(journaled ?? ''), JOURNAL_MS).data
  const latest = days?.items.find((d) => d.skipped === undefined) ?? days?.items[0]
  const day = useRequest(journaled && latest && `overview-day|${journaled}|${latest.session}`, () => fetchAgentDay(journaled ?? '', latest?.session ?? ''), JOURNAL_MS).data

  // Which broker reads the owner's money decides the first screen, so it waits rather than jump from paper to real.
  if (!book || !board || (owner && live.data === undefined)) return <div className={styles.loading}><Skeleton rows={10} /></div>

  const sent = book.sent ?? journalOrders(day)
  const past = !book.real && latest && latest.session !== today ? `${sessionWeekday(latest.session)} ${formatSession(latest.session)}` : undefined
  const held = [...book.held].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl))
  const shownTab = tab ?? (held.length === 0 && sent.length > 0 ? 'orders' : 'positions')
  const known = chosen?.book === book.id ? chosen.symbol : undefined
  const symbol = known ?? held[0]?.symbol ?? sent.find((o) => o.net !== undefined)?.symbol ?? sent[0]?.symbol ?? INDEX
  const position = held.find((p) => p.symbol === symbol)
  const order = orderFor(sent, symbol, position !== undefined, past !== undefined)
  const result: Result = book.pnl !== undefined || !past || latest?.dayPnl === undefined
    ? { label: book.real ? 'Real money today' : `${book.name} today`, pnl: book.pnl }
    : { label: `${book.name}, last session ${past}`, pnl: latest.dayPnl }
  const choose = (s: string) => setChosen({ book: book.id, symbol: s })
  const sources = paper.map((b) => ({ id: b.id, name: b.name, accountId: editable ? b.accountId : undefined, journal: b.group === 'edge' })).filter((s) => s.journal || s.accountId)

  return (
    <div className={styles.overview}>
      <Headline book={book} result={result} live={live.data} onLiveDone={live.retry} />
      {owner && live.data === null && <p className={styles.behind} role="status">Your live accounts did not answer. Trying again every 20 seconds.</p>}
      <div className={styles.grid}>
        <div className={styles.left}>
          <Accounts books={books} selected={book.id} onSelect={setPicked} />
          <Feed />
        </div>
        <div className={styles.centre}>
          <PriceChart symbol={symbol} entry={position && { price: position.entry, side: position.qty > 0 ? 'Bought' : 'Sold short' }} />
          <section aria-label="Trades" className={styles.trades}>
            <div className={styles.tradesHead}>
              <Segmented label="Trades" options={TABS} value={shownTab} onChange={setTab} />
              {shownTab === 'orders' && past && <span className={styles.quiet}>{past}</span>}
              {sources.length > 0 && <Button variant="secondary" className={styles.export} onClick={() => setExporting(true)}><Download {...ICON} />Download trades</Button>}
            </div>
            {shownTab === 'positions' ? (
              held.length === 0 ? <p className={styles.none}>No open positions in {book.name}.</p> : <Positions held={held} several={book.id === ALL_LIVE} selected={symbol} onSelect={choose} />
            ) : sent.length === 0 ? <p className={styles.none}>No orders in {book.name} yet.</p> : <Orders sent={sent} selected={symbol} onSelect={choose} />}
          </section>
        </div>
        <Insight book={book} symbol={symbol} held={position} sent={order} edge={edge} note={latest?.session === today ? day?.brainNote : undefined} past={position ? undefined : past} />
      </div>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} sources={sources} initial={book.id} />
    </div>
  )
}
