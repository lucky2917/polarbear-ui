// The overview (D-123, D-128): one account at a time on one screen. Its name, money and key figures on top; a list on
// the left, its trades, every account or the day's picks; and on the right the chosen stock, its chart over the reasons,
// the news and the alerts. The owner's brokers come first and are marked REAL, the agents' accounts PAPER. Every figure
// is the engine's or worked out from two of them.

import { Eye, EyeOff } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { isSenior } from '../agent/describe.ts'
import { Button } from '../components/Button.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { AgentConfig, EdgeDay, LiveBroker, LiveBrokerId, LiveStatus } from '../data/contract.ts'
import { useIstDay, useNow, useValue } from '../data/live.ts'
import { fetchAccess, fetchLive } from '../data/platform.ts'
import { fetchAgentAccounts, fetchAgentDay, fetchAgentDays, MAIN_AGENT } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { ExportDialog } from '../export/ExportDialog.tsx'
import { formatMoney, formatMoneyChange, formatPercent, formatQty, formatRupees, formatSession, sessionWeekday } from '../format.ts'
import { StopBroker } from '../fyers/StopBroker.tsx'
import { istToday } from '../predictions/describe.ts'
import { AccountPicker } from './AccountPicker.tsx'
import { BROKER_NAMES, journalOrders, liveBooks, orderFor, paperBook, roomLeft, type Book } from './books.ts'
import { Customise } from './Customise.tsx'
import { show, sign, useCash } from './parts.tsx'
import { prefs, setPrefs } from './prefs.ts'
import { PriceChart } from './PriceChart.tsx'
import { returnOf } from './rows.ts'
import { INDEX, SidePanel } from './SidePanel.tsx'
import { Workspace } from './Workspace.tsx'
import screen from '../components/Screen.module.css'
import styles from './Overview.module.css'

const LIVE_MS = 20_000
const BOARD_MS = 15_000
const JOURNAL_MS = 60_000

/** A failed reading is an answer here, so the page keeps asking: a broker that is slow once must not freeze the day. */
const readLive = () => fetchLive().catch(() => null)

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className={screen.figure}>
      <dt>{label}</dt>
      <dd>{children}</dd>
      {note && <dd className={screen.note}>{note}</dd>}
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

function Money({ pnl }: { pnl?: number }) {
  const { hidden } = useValue(prefs)
  const cash = useCash()
  const text = cash(pnl, formatMoneyChange)
  // The paise stand back from the rupees, when there are any on screen.
  const split = pnl !== undefined && !hidden
  return (
    <p className={screen.big} data-sign={hidden ? undefined : sign(pnl)}>
      <span>{split ? text.slice(0, -3) : text}</span>{split && <small>{text.slice(-3)}</small>}
    </p>
  )
}

function Figures({ book, pnl, past }: { book: Book; pnl?: number; past: boolean }) {
  const cash = useCash()
  const room = roomLeft(book)
  const share = book.lossLimit && room !== undefined ? Math.min(1, room / book.lossLimit) : undefined
  const long = book.held.filter((p) => p.qty > 0).length
  const up = book.held.filter((p) => p.pnl > 0).length
  const down = book.held.filter((p) => p.pnl < 0).length
  const change = returnOf({ ...book, pnl })
  return (
    <dl className={screen.figures}>
      <Fact label={past ? 'Return that day' : 'Return today'} note="of its own money"><span data-sign={sign(change)}>{show(change, formatPercent)}</span></Fact>
      <Fact label={book.real ? 'Balance' : 'Capital'} note={book.charges === undefined ? undefined : `${cash(book.charges, formatMoney)} charges today`}>{cash(book.capital, formatRupees)}</Fact>
      <Fact label="Open positions" note={book.held.length > 0 ? `${formatQty(long)} long, ${formatQty(book.held.length - long)} short` : undefined}>{formatQty(book.held.length)}</Fact>
      <Fact
        label="Winning and losing"
        note={book.held.length > 0 && <span className={screen.ratio}><i style={{ flexGrow: up }} /><b style={{ flexGrow: down }} /></span>}
      >
        {book.held.length > 0 ? <>{formatQty(up)}<small> / {formatQty(down)}</small></> : show(undefined, formatQty)}
      </Fact>
      {book.lossLimit !== undefined && (
        <Fact label="Daily loss limit left" note={share !== undefined && <span className={screen.gauge} data-low={share < 0.4 || undefined}><i style={{ width: `${share * 100}%` }} /></span>}>
          {cash(room, (n) => formatRupees(Math.round(n / 100) * 100))}
        </Fact>
      )}
    </dl>
  )
}

type Props = { agents: AgentConfig[]; editable: boolean; edge?: EdgeDay; picks?: { count: number; content: ReactNode } }

export function Overview({ agents, editable, edge, picks }: Props) {
  const today = istToday(useIstDay())
  const now = useNow()
  const { account, hidden, panels } = useValue(prefs)
  const owner = useRequest('access', fetchAccess).data?.analytics ?? false
  const live = useRequest(owner ? 'overview-live' : undefined, readLive, LIVE_MS)
  const board = useRequest('agent-accounts', fetchAgentAccounts, BOARD_MS).data
  const accounts = board?.state === 'ready' ? board.accounts : undefined
  const [picked, setPicked] = useState<string>()
  const [chosen, setChosen] = useState<{ book: string; symbol: string }>()
  const [exporting, setExporting] = useState(false)

  const real = live.data ? liveBooks(live.data) : []
  const paper = agents.map((a) => paperBook(a, accounts?.items.find((x) => x.agentId === a.id), accounts?.asOfT ?? now))
  const books = [...real, ...paper]
  const find = (id: string | undefined) => books.find((b) => b.id === id)
  const book = find(picked) ?? find(account) ?? real.find((b) => b.pnl !== undefined) ?? find(MAIN_AGENT) ?? paper[0]

  const journaled = book && !book.real && !isSenior(book.id) ? book.id : undefined
  const days = useRequest(journaled && `agent-days|${journaled}`, () => fetchAgentDays(journaled ?? ''), JOURNAL_MS).data
  const latest = days?.items.find((d) => d.skipped === undefined) ?? days?.items[0]
  const day = useRequest(journaled && latest && `overview-day|${journaled}|${latest.session}`, () => fetchAgentDay(journaled ?? '', latest?.session ?? ''), JOURNAL_MS).data

  // Which broker reads the owner's money decides the first screen, so it waits rather than jump from paper to real.
  if (!book || !board || (owner && live.data === undefined)) return <div className={screen.loading}><Skeleton rows={10} /></div>

  const sent = book.sent ?? journalOrders(day)
  const past = !book.real && latest && latest.session !== today ? `${sessionWeekday(latest.session)} ${formatSession(latest.session)}` : undefined
  // Before its first order of the day an account shows its last session, dated, rather than an empty figure.
  const lastResult = book.pnl === undefined && past !== undefined && latest?.dayPnl !== undefined ? latest.dayPnl : undefined
  const pnl = lastResult ?? book.pnl
  const when = lastResult !== undefined ? `Last session, ${past}` : book.real ? 'Today, before charges' : 'Today, after charges'
  const biggest = [...book.held].sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl))[0]
  const known = chosen?.book === book.id ? chosen.symbol : undefined
  const symbol = known ?? biggest?.symbol ?? sent.find((o) => o.net !== undefined)?.symbol ?? sent[0]?.symbol ?? INDEX
  const position = book.held.find((p) => p.symbol === symbol)
  const order = orderFor(sent, symbol, position !== undefined, past !== undefined)
  const choose = (s: string) => setChosen({ book: book.id, symbol: s })
  const sources = paper.map((b) => ({ id: b.id, name: b.name, accountId: editable ? b.accountId : undefined, journal: b.group === 'edge' })).filter((s) => s.journal || s.accountId)
  const Hide = hidden ? EyeOff : Eye
  const detail = panels.chart || panels.side

  return (
    <div className={screen.screen}>
      <header className={screen.headline} aria-label="Overview">
        <div className={screen.money}>
          <AccountPicker books={books} book={book} onSelect={setPicked} />
          <Money pnl={pnl} />
          <p className={screen.when}>{when}</p>
        </div>
        {panels.figures && <Figures book={book} pnl={pnl} past={lastResult !== undefined} />}
        <div className={screen.controls}>
          <div className={screen.buttons}>
            <Button variant="secondary" aria-pressed={hidden} aria-label={hidden ? 'Show amounts' : 'Hide amounts'} title={hidden ? 'Show amounts' : 'Hide amounts'} onClick={() => setPrefs({ hidden: !hidden })}>
              <Hide size={16} strokeWidth={1.5} aria-hidden="true" />
            </Button>
            <Customise owner={owner} />
          </div>
          {live.data && panels.brokers && (
            <div className={styles.brokers}>
              <Broker id="fyers" view={live.data as LiveStatus} onDone={live.retry} />
              {live.data.zerodha && <Broker id="zerodha" view={live.data.zerodha} onDone={live.retry} />}
            </div>
          )}
        </div>
      </header>
      {owner && live.data === null && <p className={styles.behind} role="status">Your live accounts did not answer. Trying again every 20 seconds.</p>}
      <div className={screen.columns} data-detail={detail || undefined}>
        <Workspace book={book} books={books} sent={sent} past={past} symbol={symbol} onSymbol={choose} onBook={setPicked} picks={picks} onDownload={sources.length > 0 ? () => setExporting(true) : undefined} />
        {detail && (
          <div className={screen.detail}>
            {panels.chart && <PriceChart symbol={symbol} entry={position && { price: position.entry, side: position.qty > 0 ? 'Bought' : 'Sold short' }} />}
            {panels.side && <SidePanel book={book} symbol={symbol} held={position} sent={order} edge={edge} note={latest?.session === today ? day?.brainNote : undefined} past={position ? undefined : past} onSymbol={choose} />}
          </div>
        )}
      </div>
      <ExportDialog open={exporting} onClose={() => setExporting(false)} sources={sources} initial={book.id} />
    </div>
  )
}
