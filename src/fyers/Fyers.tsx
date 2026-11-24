// The owner's live trading on their own Fyers and Zerodha accounts: each broker's daily login, what the copied
// Morning Edge agent sent, the broker's own positions and orders, a test order, and a stop for each. The engine answers PB_ADMIN_EMAILS alone and tells
// anyone else there is no such endpoint, so for them this page goes home and never shows it exists.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero } from '../components/Hero.tsx'
import { Modal } from '../components/Modal.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { FyersOrder, LiveBroker, LiveBrokerId, LiveStatus, LiveTestOrder } from '../data/contract.ts'
import { connectBroker, fetchLive, sendLiveTestOrder, stopLive } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { MISSING, formatMoneyChange, formatQty, formatRupees } from '../format.ts'
import styles from './Fyers.module.css'

const REFRESH_MS = 15_000
// Fyers' order statuses (API v3 appendix); core maps Zerodha's onto the same codes.
const STATUS: Record<number, string> = { 1: 'Cancelled', 2: 'Filled', 4: 'In transit', 5: 'Rejected', 6: 'Pending', 7: 'Expired' }
const MODES: Record<LiveStatus['mode'], { chip: string; words: string }> = {
  off: { chip: 'Off', words: 'Nothing is sent or worked out. PB_LIVE_MODE on the server turns it on.' },
  shadow: { chip: 'Shadow', words: 'Every order is worked out and logged each morning; nothing is sent to a broker.' },
  live: { chip: 'Live', words: "Each trading morning the Morning Edge agent's orders go to your broker accounts." },
}
const BROKERS: Record<LiveBrokerId, { name: string; balance: string; settings: string }> = {
  fyers: { name: 'Fyers', balance: 'Fyers Available Balance', settings: 'FYERS_LIVE_' },
  zerodha: { name: 'Zerodha', balance: 'Zerodha equity margin', settings: 'ZERODHA_LIVE_' },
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

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.heading}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Stat({ label, children, small }: { label: string; children: ReactNode; small?: ReactNode }) {
  return (
    <div className={styles.stat}>
      <span className={styles.label}>{label}</span>
      <span className={styles.figure}>{children}</span>
      {small && <span className={styles.small}>{small}</span>}
    </div>
  )
}

type Part = { data: LiveStatus; view: LiveBroker; broker: LiveBrokerId }

function Today({ data, view, broker }: Part) {
  const today = view.today
  const pnl = view.fyers?.overall.pl_total
  return (
    <div className={styles.stats}>
      <Stat label="Mode" small={MODES[data.mode].words}>
        <Chip tone={data.mode === 'live' ? 'aurora' : 'muted'}>{MODES[data.mode].chip}</Chip>
      </Stat>
      <Stat label={BROKERS[broker].name} small={view.connected && view.connectedUntil ? `until ${clock(view.connectedUntil)}` : 'connect each trading day before 09:00'}>
        {!view.configured ? 'Not set up' : view.connected ? 'Connected' : 'Not connected'}
      </Stat>
      <Stat label="Balance" small={BROKERS[broker].balance}>
        {view.fyers ? rupees(view.fyers.balance) : MISSING}
      </Stat>
      <Stat label="Copying" small={today?.scale ? `quantities × ${today.scale.toFixed(3)}` : 'chosen each morning by the balance'}>
        {today?.tier_name ?? MISSING}
      </Stat>
      <Stat label="Day P&L" small={`stops at a ${Math.round(data.lossStop * 100)}% loss of the balance`}>
        <span data-sign={pnl === undefined ? undefined : sign(pnl)}>{pnl === undefined ? MISSING : change(pnl)}</span>
      </Stat>
    </div>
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
  if (sent.length === 0) return <p className={styles.empty}>No live orders today.</p>
  const book = new Map<string, FyersOrder>((view.fyers?.orders ?? []).map((o) => [o.id, o]))
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Stock</th>
            <th>Side</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Limit</th>
            <th>Status</th>
            <th className={table.num}>Filled</th>
            <th className={table.num}>Avg price</th>
            <th>{BROKERS[broker].name} says</th>
          </tr>
        </thead>
        <tbody>
          {sent.map((o) => {
            const at = o.id ? book.get(o.id) : undefined
            const status = o.shadow ? 'Shadow' : at ? (STATUS[at.status] ?? String(at.status)) : o.unsure ? 'Unconfirmed' : o.ok ? 'Sent' : 'Refused'
            return (
              <tr key={o.tag}>
                <td>{o.symbol.replace(/^NSE:|-EQ$/g, '')}</td>
                <td>{o.side === 'buy' ? 'Buy' : 'Sell short'}</td>
                <td className={table.num}>{formatQty(o.qty)}</td>
                <td className={table.num}>{rupees(o.limit)}</td>
                <td>{status}</td>
                <td className={table.num}>{at ? formatQty(at.filledQty) : MISSING}</td>
                <td className={table.num}>{at?.tradedPrice ? rupees(at.tradedPrice) : MISSING}</td>
                <td className={styles.small}>{at?.message || o.message || MISSING}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Positions({ view, broker }: Part) {
  const name = BROKERS[broker].name
  const held = view.fyers?.positions ?? []
  if (held.length === 0) return <p className={styles.empty}>{view.fyers ? `No positions at ${name} today.` : `${name} is not connected.`}</p>
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Stock</th>
            <th className={table.num}>Net qty</th>
            <th className={table.num}>Avg</th>
            <th className={table.num}>Last</th>
            <th className={table.num}>P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {held.map((p) => (
            <tr key={p.symbol}>
              <td>{p.symbol.replace(/^NSE:|-EQ$/g, '')}</td>
              <td className={table.num}>{formatQty(p.netQty)}</td>
              <td className={table.num}>{rupees(p.netAvg)}</td>
              <td className={table.num}>{rupees(p.ltp)}</td>
              <td className={table.num} data-sign={sign(p.pl)}>
                {change(p.pl)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function said(line: Record<string, unknown>): string {
  for (const key of ['reason', 'why', 'error']) if (typeof line[key] === 'string') return line[key] as string
  const answer = line.answer as { message?: string } | undefined
  return answer?.message ?? ''
}

function Log({ view }: Part) {
  if (view.journal.length === 0) return <p className={styles.empty}>Nothing logged today.</p>
  return (
    <ol className={styles.log}>
      {[...view.journal].reverse().map((line, i) => (
        <li key={`${line.t}-${i}`}>
          <span className={styles.small}>{clock(line.t)}</span> <strong>{line.kind}</strong> {said(line)}
        </li>
      ))}
    </ol>
  )
}

type Asking = 'test' | 'stop' | undefined

function Actions({ view, broker, onDone }: Part & { onDone: () => void }) {
  const name = BROKERS[broker].name
  const [asking, setAsking] = useState<Asking>()
  const [busy, setBusy] = useState(false)
  const [tested, setTested] = useState<LiveTestOrder>()
  // Only the stop reloads the day at once; a reload drops what is on screen, so the test order's answer stays put.
  async function run<T>(work: () => Promise<T>, done: (answer: T) => void, reload = false) {
    setBusy(true)
    try {
      done(await work())
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'That did not go through; try again.', 'error')
    } finally {
      setBusy(false)
      setAsking(undefined)
      if (reload) onDone()
    }
  }
  return (
    <>
      <div className={styles.actions}>
        {view.configured && (
          <Button variant={view.connected ? 'secondary' : 'primary'} disabled={busy} onClick={() => void run(() => connectBroker(broker), goToLogin)}>
            {view.connected ? `Connect ${name} again` : `Connect ${name}`}
          </Button>
        )}
        <Button variant="secondary" disabled={busy || !view.connected} onClick={() => setAsking('test')}>
          Send test order
        </Button>
        <Button variant="danger" disabled={busy || view.stopRequested} onClick={() => setAsking('stop')}>
          Stop {name} today
        </Button>
      </div>
      {tested && (
        <p className={styles.line} role="status">
          Test order: {name} said “{tested.placed.message ?? tested.placed.s}”{tested.placed.id ? `, order ${tested.placed.id}` : ''}
          {tested.cancelled ? `; cancel: “${tested.cancelled.message ?? tested.cancelled.s}”` : ''}.
        </p>
      )}
      <Modal open={asking === 'test'} title="Send a test order" onClose={() => setAsking(undefined)}>
        <p className={styles.line}>
          This sends a real order from the server to your {name} account: buy 1 SBIN at a limit 2% under its last price, then cancel it at once. It
          shows the link works and should not fill.
        </p>
        <div className={styles.actions}>
          <Button variant="primary" disabled={busy} onClick={() => void run(() => sendLiveTestOrder(broker), setTested)}>
            Send it
          </Button>
          <Button variant="ghost" onClick={() => setAsking(undefined)}>
            Cancel
          </Button>
        </div>
      </Modal>
      <Modal open={asking === 'stop'} title={`Stop ${name} today`} onClose={() => setAsking(undefined)}>
        <p className={styles.line}>
          Nothing more goes to {name} today and every open position there is closed now. The other broker keeps trading, and paper trading is
          not touched.
        </p>
        <div className={styles.actions}>
          <Button variant="danger" disabled={busy} onClick={() => void run(() => stopLive(broker), () => toast(`Live trading on ${name} is stopped for today.`), true)}>
            Stop now
          </Button>
          <Button variant="ghost" onClick={() => setAsking(undefined)}>
            Keep trading
          </Button>
        </div>
      </Modal>
    </>
  )
}

export function Fyers() {
  const live = useRequest('live', fetchLive, REFRESH_MS)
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
  return (
    <div className={styles.page}>
      <Hero
        label="Fyers live"
        kicker={<Chip tone="aurora">Admin</Chip>}
        title="Fyers live trading"
        lede="Your own Fyers and Zerodha accounts copying the Morning Edge agent with real money. Paper accounts are never touched."
      />
      <div className={styles.work}>
        {live.failed ? (
          <ErrorState message="Could not load live trading." onRetry={live.retry} />
        ) : !data ? (
          <Skeleton rows={8} />
        ) : (
          <>
            <Section title="Today">
              <Today data={data} view={data} broker="fyers" />
              <Notes data={data} view={data} broker="fyers" />
              <Actions data={data} view={data} broker="fyers" onDone={live.retry} />
            </Section>
            <Section title="Orders sent today">
              <Orders data={data} view={data} broker="fyers" />
            </Section>
            <Section title="Positions at Fyers">
              <Positions data={data} view={data} broker="fyers" />
            </Section>
            <Section title="Log">
              <Log data={data} view={data} broker="fyers" />
            </Section>
            {data.zerodha && (
              <>
                <Section title="Zerodha today">
                  <Today data={data} view={data.zerodha} broker="zerodha" />
                  <Notes data={data} view={data.zerodha} broker="zerodha" />
                  <Actions data={data} view={data.zerodha} broker="zerodha" onDone={live.retry} />
                </Section>
                <Section title="Orders sent to Zerodha">
                  <Orders data={data} view={data.zerodha} broker="zerodha" />
                </Section>
                <Section title="Positions at Zerodha">
                  <Positions data={data} view={data.zerodha} broker="zerodha" />
                </Section>
                <Section title="Zerodha journal">
                  <Log data={data} view={data.zerodha} broker="zerodha" />
                </Section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
