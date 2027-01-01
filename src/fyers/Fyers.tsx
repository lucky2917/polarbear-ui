// The owner's live trading on their own Fyers and Zerodha accounts: each broker's daily login, what the copied
// Morning Edge agent sent, the broker's own positions and orders, a test order, and a stop for each. The engine answers PB_ADMIN_EMAILS alone and tells
// anyone else there is no such endpoint, so for them this page goes home and never shows it exists.

import { useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { Modal } from '../components/Modal.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { FyersOrder, LiveBroker, LiveBrokerId, LiveStatus, LiveTestOrder } from '../data/contract.ts'
import { connectBroker, fetchLive, sendLiveTestOrder } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { ORDER_STATUS, plainSymbol } from '../overview/books.ts'
import { MISSING, formatMoneyChange, formatQty, formatRupees } from '../format.ts'
import side from '../overview/SidePanel.module.css'
import { StopBroker } from './StopBroker.tsx'
import styles from './Fyers.module.css'

const REFRESH_MS = 15_000
const MODES: Record<LiveStatus['mode'], { chip: string; words: string }> = {
  off: { chip: 'Off', words: 'Nothing is sent or worked out. PB_LIVE_MODE on the server turns it on.' },
  shadow: { chip: 'Dry run', words: 'Every order is worked out and logged each morning; nothing is sent to a broker.' },
  live: { chip: 'Live', words: "Each trading morning the Morning Edge agent's orders go to your broker accounts." },
}
const BROKERS: Record<LiveBrokerId, { name: string; balance: string; settings: string }> = {
  fyers: { name: 'Fyers', balance: 'available balance', settings: 'FYERS_LIVE_' },
  zerodha: { name: 'Zerodha', balance: 'equity margin', settings: 'ZERODHA_LIVE_' },
}

// The login page is Fyers' or Kite's own; any other address from the server is refused rather than followed. The
// mock engine answers with a page of this site.
export function loginTarget(url: string, site: string = window.location.origin): string | undefined {
  const target = new URL(url, site)
  const broker = target.protocol === 'https:' && (/(^|\.)fyers\.in$/.test(target.hostname) || target.hostname === 'kite.zerodha.com')
  return broker || target.origin === site ? target.toString() : undefined
}

function goToLogin({ url }: { url: string }) {
  const target = loginTarget(url)
  if (target) window.location.assign(target)
  else toast('The server sent a login link that is not the broker’s. Nothing was opened.', 'error')
}

const rupees = (r: number) => formatRupees(Math.round(r * 100))
const change = (r: number) => formatMoneyChange(Math.round(r * 100))
const clock = (iso: string) => iso.slice(11, 16)
const sign = (n: number) => (n === 0 ? undefined : n > 0 ? 1 : -1)

const ROWS = `${table.table} ${screen.table} ${screen.plain}`

type Part = { data: LiveStatus; view: LiveBroker; broker: LiveBrokerId }

function Today({ data, view, broker }: Part) {
  const today = view.today
  const pnl = view.fyers?.overall.pl_total
  return (
    <dl className={`${side.facts} ${styles.facts}`}>
      <div>
        <dt>Balance</dt>
        <dd>{view.fyers ? rupees(view.fyers.balance) : MISSING}</dd>
        <dd className={side.note}>{BROKERS[broker].balance}</dd>
      </div>
      <div>
        <dt>Day P&amp;L</dt>
        <dd data-sign={pnl === undefined ? undefined : sign(pnl)}>{pnl === undefined ? MISSING : change(pnl)}</dd>
        <dd className={side.note}>stops at a {Math.round(data.lossStop * 100)}% loss</dd>
      </div>
      <div>
        <dt>Copying</dt>
        <dd>{today?.tier_name ?? MISSING}</dd>
        <dd className={side.note}>{today?.scale ? `quantities × ${today.scale.toFixed(3)}` : 'chosen each morning'}</dd>
      </div>
    </dl>
  )
}

function Notes({ data, view, broker }: Part) {
  const notes = [
    !view.configured && `The ${BROKERS[broker].settings} settings are not on the server yet, so live trading cannot start.`,
    view.fyersError && view.configured && view.fyersError,
    view.today?.reason && data.mode !== 'off' && `Today: ${view.today.reason}`,
    view.today?.stopped && `Stopped: ${view.today.stopped}`,
    view.stopRequested && `Live trading on ${BROKERS[broker].name} was stopped from this page for the rest of today.`,
  ].filter((n): n is string => Boolean(n))
  if (notes.length === 0) return null
  return (
    <ul className={styles.notes}>
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  )
}

function Orders({ view, broker }: Part) {
  const sent = view.today?.orders ?? []
  if (sent.length === 0) return <p className={screen.none}>No live orders to {BROKERS[broker].name} today.</p>
  const book = new Map<string, FyersOrder>((view.fyers?.orders ?? []).map((o) => [o.id, o]))
  return (
    <table className={ROWS}>
      <thead>
        <tr>
          <th>Stock</th>
          <th>Side</th>
          <th className={table.num}>Qty</th>
          <th data-hide="phone" className={table.num}>Limit</th>
          <th>Status</th>
          <th data-hide="phone" className={table.num}>Filled</th>
          <th className={table.num}>Avg price</th>
          <th data-hide="narrow">{BROKERS[broker].name} says</th>
        </tr>
      </thead>
      <tbody>
        {sent.map((o) => {
          const at = o.id ? book.get(o.id) : undefined
          const status = o.shadow ? 'Dry run' : at ? (ORDER_STATUS[at.status] ?? String(at.status)) : o.unsure ? 'Unconfirmed' : o.ok ? 'Sent' : 'Refused'
          return (
            <tr key={o.tag}>
              <td>{plainSymbol(o.symbol)}</td>
              <td>{o.side === 'buy' ? 'Buy' : 'Sell short'}</td>
              <td className={table.num}>{formatQty(o.qty)}</td>
              <td data-hide="phone" className={table.num}>{rupees(o.limit)}</td>
              <td>{status}</td>
              <td data-hide="phone" className={table.num}>{at ? formatQty(at.filledQty) : MISSING}</td>
              <td className={table.num}>{at?.tradedPrice ? rupees(at.tradedPrice) : MISSING}</td>
              <td data-hide="narrow" className={styles.says} title={at?.message || o.message || undefined}>{at?.message || o.message || MISSING}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Positions({ view, broker }: Part) {
  const name = BROKERS[broker].name
  const held = view.fyers?.positions ?? []
  if (held.length === 0) return <p className={screen.none}>{view.fyers ? `No positions at ${name} today.` : `${name} is not connected.`}</p>
  return (
    <table className={ROWS}>
      <thead>
        <tr>
          <th>Stock</th>
          <th className={table.num}>Net qty</th>
          <th data-hide="phone" className={table.num}>Avg price</th>
          <th className={table.num}>Last price</th>
          <th className={table.num}>P&amp;L</th>
        </tr>
      </thead>
      <tbody>
        {held.map((p) => (
          <tr key={p.symbol}>
            <td>{plainSymbol(p.symbol)}</td>
            <td className={table.num}>{formatQty(p.netQty)}</td>
            <td data-hide="phone" className={table.num}>{rupees(p.netAvg)}</td>
            <td className={table.num}>{rupees(p.ltp)}</td>
            <td className={table.num} data-sign={sign(p.pl)}>
              {change(p.pl)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function said(line: Record<string, unknown>): string {
  for (const key of ['reason', 'why', 'error']) if (typeof line[key] === 'string') return line[key] as string
  const answer = line.answer as { message?: string } | undefined
  return answer?.message ?? ''
}

function Log({ view }: Part) {
  if (view.journal.length === 0) return <p className={screen.none}>Nothing logged today.</p>
  return (
    <ol className={styles.log}>
      {[...view.journal].reverse().map((line, i) => (
        <li key={`${line.t}-${i}`}>
          <time className={styles.small}>{clock(line.t)}</time>
          <span><b>{line.kind}</b> {said(line)}</span>
        </li>
      ))}
    </ol>
  )
}

function Actions({ view, broker, onDone }: Part & { onDone: () => void }) {
  const name = BROKERS[broker].name
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tested, setTested] = useState<LiveTestOrder>()
  // No reload after these: it drops what is on screen, and the test order's answer must stay put.
  async function run<T>(work: () => Promise<T>, done: (answer: T) => void) {
    setBusy(true)
    try {
      done(await work())
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'That did not go through; try again.', 'error')
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }
  return (
    <>
      <div className={styles.actions}>
        {view.configured && (
          <Button variant={view.connected ? 'secondary' : 'primary'} disabled={busy} onClick={() => void run(() => connectBroker(broker), goToLogin)}>
            {view.connected ? 'Connect again' : `Connect ${name}`}
          </Button>
        )}
        <Button variant="secondary" disabled={busy || !view.connected} onClick={() => setAsking(true)}>
          Send test order
        </Button>
        <StopBroker broker={broker} name={name} disabled={busy || view.stopRequested} onDone={onDone} />
      </div>
      {tested && (
        <p className={styles.line} role="status">
          Test order: {name} said “{tested.placed.message ?? tested.placed.s}”{tested.placed.id ? `, order ${tested.placed.id}` : ''}
          {tested.cancelled ? `; cancel: “${tested.cancelled.message ?? tested.cancelled.s}”` : ''}.
        </p>
      )}
      <Modal open={asking} title="Send a test order" onClose={() => setAsking(false)}>
        <p className={styles.line}>
          This sends a real order from the server to your {name} account: buy 1 SBIN at a limit 2% under its last price, then cancel it at once. It
          shows the link works and should not fill.
        </p>
        <div className={styles.actions}>
          <Button variant="primary" disabled={busy} onClick={() => void run(() => sendLiveTestOrder(broker), setTested)}>
            Send it
          </Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  )
}

/** One broker's day: its login, its money, and the two things that can be done to it. Both stay on screen, so each stop is one click away. */
function Broker(props: Part & { onDone: () => void }) {
  const { view, broker } = props
  return (
    <section className={`${screen.panel} ${styles.broker}`} aria-label={BROKERS[broker].name}>
      <div className={styles.head}>
        <h2>{BROKERS[broker].name}</h2>
        <Chip tone={view.connected ? 'up' : 'warn'}>{!view.configured ? 'Not set up' : view.connected ? 'Connected' : 'Not connected'}</Chip>
        <span className={styles.small}>{view.connected && view.connectedUntil ? `until ${clock(view.connectedUntil)}` : 'connect before 09:00'}</span>
      </div>
      <Today {...props} />
      <Notes {...props} />
      <Actions {...props} />
    </section>
  )
}

const PARTS = [
  { value: 'orders', label: 'Orders sent' },
  { value: 'positions', label: 'Positions' },
  { value: 'log', label: 'Log' },
] as const

const CHOICES = [
  { value: 'fyers', label: 'Fyers' },
  { value: 'zerodha', label: 'Zerodha' },
] as const

/** The head's figures add only the brokers that answered, and say which those are. */
function LiveHero({ data }: { data?: LiveStatus }) {
  const views = data ? [{ id: 'fyers' as const, view: data as LiveBroker }, ...(data.zerodha ? [{ id: 'zerodha' as const, view: data.zerodha }] : [])] : []
  const priced = views.filter((v) => v.view.fyers?.overall.pl_total !== undefined)
  const pnl = priced.reduce((sum, v) => sum + (v.view.fyers?.overall.pl_total ?? 0), 0)
  const read = views.filter((v) => v.view.fyers)
  const names = (of: typeof views) => of.map((v) => BROKERS[v.id].name).join(' and ')
  return (
    <Hero
      label="Live accounts"
      kicker={<><Chip tone="aurora">Admin</Chip>{data && <Chip tone={data.mode === 'live' ? 'warn' : 'muted'}>{data.mode === 'live' ? 'Real money' : MODES[data.mode].chip}</Chip>}</>}
      title="Live accounts"
      figure={<HeroFigure value={priced.length ? change(pnl) : MISSING} sign={priced.length ? sign(pnl) : undefined} words={priced.length ? `today at ${names(priced)}` : 'day P&L shows once a broker is connected'} />}
      figures={
        data && (
          <>
            <Figure label="Balance" note={read.length ? names(read) : 'no broker connected'}>
              {read.length ? rupees(read.reduce((sum, v) => sum + (v.view.fyers?.balance ?? 0), 0)) : MISSING}
            </Figure>
            <Figure label="Brokers connected" note="each trading day before 09:00">{views.filter((v) => v.view.connected).length} of {views.length}</Figure>
            <Figure label="Open positions" note="at the brokers now">
              {read.length ? formatQty(read.reduce((sum, v) => sum + (v.view.fyers?.positions.filter((p) => p.netQty !== 0).length ?? 0), 0)) : MISSING}
            </Figure>
            <Figure label="Loss stop" note="of each balance, each day">{Math.round(data.lossStop * 100)}%</Figure>
          </>
        )
      }
      lede={data ? `${MODES[data.mode].words} Paper accounts are never touched.` : undefined}
    />
  )
}

export function Fyers() {
  const live = useRequest('live', fetchLive, REFRESH_MS)
  const [chosen, setChosen] = useState<LiveBrokerId>('fyers')
  const [part, setPart] = useState<(typeof PARTS)[number]['value']>('orders')
  const [params, setParams] = useSearchParams()
  const connected = params.get('connected')
  const failed = params.get('error')
  // Said once, however often the effect runs before the address is cleared.
  const told = useRef(false)
  useEffect(() => {
    if ((!connected && !failed) || told.current) return
    told.current = true
    if (connected) toast(connected === 'zerodha' ? 'Zerodha is connected for today.' : 'Fyers is connected for today.')
    if (failed) toast(`The broker login did not work: ${failed}`, 'error')
    setParams({}, { replace: true })
  }, [connected, failed, setParams])
  if (live.error instanceof ApiError && live.error.status === 404) return <Navigate to="/" replace />
  const data = live.data
  const shown = data && { data, broker: chosen, view: (chosen === 'zerodha' && data.zerodha) || data }
  return (
    <div className={screen.screen}>
      <LiveHero data={data} />
      {live.failed ? (
        <ErrorState message="Could not load live trading." onRetry={live.retry} />
      ) : !data || !shown ? (
        <Skeleton rows={8} />
      ) : (
        <div className={`${screen.columns} ${styles.columns}`}>
          <div className={styles.brokers}>
            <Broker data={data} view={data} broker="fyers" onDone={live.retry} />
            {data.zerodha && <Broker data={data} view={data.zerodha} broker="zerodha" onDone={live.retry} />}
          </div>
          <section className={screen.panel} aria-label={`The day at ${BROKERS[chosen].name}`}>
            <div className={`${screen.panelHead} ${styles.dayHead}`}>
              <Tabs label="The day" tabs={PARTS} value={part} onChange={setPart} />
              {data.zerodha && <Segmented label="Broker" options={CHOICES} value={chosen} onChange={setChosen} />}
            </div>
            <div key={`${chosen}-${part}`} className={screen.body} tabIndex={0}>
              {part === 'orders' ? <Orders {...shown} /> : part === 'positions' ? <Positions {...shown} /> : <Log {...shown} />}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
