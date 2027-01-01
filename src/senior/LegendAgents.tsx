// The rule-based agents on paper: three accounts with what each reads and is waiting for, what it did and the evidence,
// then the health of the data they trade on (Layer 2's own timing and checks) and the news.

import { useState, type ReactNode } from 'react'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import { Sparkline } from '../components/Sparkline.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatMoney, formatMoneyChange, formatTime, MISSING } from '../format.ts'
import { webLink } from '../research/describe.ts'
import { Inside } from './Inside.tsx'
import { describeLine, describeReading, describeTone, fetchBoard, fetchHeart, percent, STALE_MS, type AgentView, type Board, type Heartbeat, type NewsItem } from './legend.ts'
import styles from './LegendAgents.module.css'

const REFRESH_MS = 15_000
const HEART_MS = 2_000
const HEART_LATE_MS = 10_000
const JOURNAL_MAX = 12
const NEWS_MAX = 12

const rupees = (r: number | undefined) => (r === undefined ? MISSING : formatMoney(Math.round(r * 100)))
const change = (r: number | undefined) => (r === undefined ? MISSING : formatMoneyChange(Math.round(r * 100)))
const sign = (n: number | undefined) => (n === undefined || n === 0 ? undefined : n > 0 ? '1' : '-1')
const clock = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isFinite(t) ? formatTime(t) : MISSING
}
const book = (id: string) => id.replaceAll('_', ' ')
const seconds = (s: number | null | undefined) => (s == null ? MISSING : `${s.toFixed(s < 0.1 ? 3 : 2)} s`)

function Figure({ label, children, signed }: { label: string; children: ReactNode; signed?: number }) {
  return (
    <div className={styles.figure}>
      <dt>{label}</dt>
      <dd data-sign={sign(signed)}>{children}</dd>
    </div>
  )
}

function Agent({ agent }: { agent: AgentView }) {
  const paths = agent.paths ?? []
  const journal = [...(agent.journal ?? [])].reverse().slice(0, JOURNAL_MAX)
  return (
    <article className={styles.agent} aria-label={agent.title}>
      <header className={styles.agentHead}>
        <h3>{agent.title}</h3>
        <Chip tone="muted">{rupees(agent.capital)}</Chip>
        {agent.trading ? <Chip tone="aurora">Trading</Chip> : <Chip tone="warn">Sitting out</Chip>}
      </header>
      <p className={styles.plan}>{agent.plan}</p>
      {agent.trading && (
        <>
          <dl className={styles.figures}>
            <Figure label="Equity">{rupees(agent.equity)}</Figure>
            <Figure label="Today" signed={agent.today}>{change(agent.today)}</Figure>
            <Figure label="Charges">{rupees(agent.charges)}</Figure>
            <Figure label="Executed trades">{agent.fills ?? MISSING}</Figure>
          </dl>
          <ul className={styles.status}>
            {paths.flatMap((p) =>
              p.markets.map((u) => {
                const m = agent.markets?.[u]
                return (
                  <li key={`${p.name}:${u}`}>
                    <strong>{u}</strong>
                    <span>{p.status[u] || MISSING}</span>
                    <span className={styles.inputs} data-stale={m && m.stale.length > 0 ? '' : undefined}>
                      {m ? `${m.contract ?? MISSING} at ${m.last ?? MISSING} · ${m.stale.length ? m.stale.join('; ') : 'inputs fresh'}` : MISSING}
                    </span>
                    {m?.read && <span className={styles.inputs}>{`Reads: ${describeReading(m.read)}`}</span>}
                  </li>
                )
              }),
            )}
          </ul>
          {(agent.positions ?? []).length > 0 && (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr><th>Contract</th><th className={table.num}>Lots</th><th className={table.num}>Entry</th><th className={table.num}>Last</th><th className={table.num}>P&amp;L</th></tr>
                </thead>
                <tbody>
                  {(agent.positions ?? []).map((h) => (
                    <tr key={h.symbol}>
                      <td>{h.symbol}</td>
                      <td className={table.num}>{h.lots}</td>
                      <td className={table.num}>{h.price}</td>
                      <td className={table.num}>{h.last}</td>
                      <td className={table.num} data-sign={sign(h.pnl)}>{change(h.pnl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h4 className={styles.sub}>Today</h4>
          {journal.length === 0 ? <p className={styles.empty}>Nothing done yet today.</p> : (
            <ol className={styles.journal}>
              {journal.map((line, i) => (
                <li key={`${line.at}-${i}`} data-kind={line.kind}>
                  <time>{clock(line.at)}</time>
                  <span>{describeLine(line)}</span>
                </li>
              ))}
            </ol>
          )}
          <details className={styles.rules}>
            <summary>Rules it follows</summary>
            <ul>
              {paths.flatMap((p) => p.cards.map((c) => (
                <li key={`${p.name}:${c.id}`}>
                  <span>{c.rule}</span>
                  <span className={styles.source}>{c.book ? `${c.legend}, ${book(c.book)}, p. ${c.page}` : `${c.legend} (no book rule)`}</span>
                </li>
              )))}
            </ul>
          </details>
        </>
      )}
      <ul className={styles.evidence}>
        {agent.evidence.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </article>
  )
}

// boardLive: the paper run's board is fresh, so a missing pulse is a fault, not a run that has not started
type PulseState = { heart: Heartbeat | null | undefined; late: boolean; failed: boolean; retry: () => void; boardLive: boolean }

function PulseLine({ pulse }: { pulse: PulseState }) {
  const { heart } = pulse
  if (pulse.failed) return <ErrorState message="Could not load the data engine's heartbeat." onRetry={pulse.retry} />
  if (heart === undefined) return <Skeleton rows={1} />
  if (heart === null) {
    return pulse.boardLive
      ? <p className={styles.staleList}>No heartbeat: paper trading is on, but the data engine sends none. Its feed is not being watched.</p>
      : <p className={styles.empty}>No heartbeat yet: the data engine sends one every second while paper trading is on.</p>
  }
  if (pulse.late) return <p className={styles.staleList}>{`No heartbeat since ${clock(heart.at)}: the data engine has stopped, or this page cannot reach it.`}</p>
  const open = heart.alerts.length
  return (
    <p className={styles.empty}>
      <Chip tone={open ? 'down' : 'aurora'}>{`Heartbeat ${clock(heart.at)}`}</Chip>
      {` Every frame is timed as it arrives and judged every second. Loop busy ${heart.busy == null ? MISSING : `${Math.round(heart.busy * 100)}%`} · loop wait ${seconds(heart.stall_s)} · ${open ? `${open} alert${open > 1 ? 's' : ''} open` : 'no alert open'}.`}
    </p>
  )
}

function Heart({ board, pulse }: { board: Board; pulse: PulseState }) {
  const { flow } = board
  const { heart } = pulse
  const sources = flow.sources.filter((s) => s.source !== 'feed')
  const stale = sources.filter((s) => s.stale)
  const checks = heart?.checks.length ? heart.checks : (flow.checks ?? [])
  const markets = Object.entries(heart?.markets ?? {})
  return (
    <div className={styles.flow}>
      <PulseLine pulse={pulse} />
      {heart && !pulse.late && heart.alerts.length > 0 && (
        <ul className={styles.checks} aria-label="Open alerts">
          {heart.alerts.map(([since, text]) => (
            <li key={text}>
              <Chip tone="down">ALERT</Chip>
              <span>
                {text}
                <span className={styles.source}>{` · since ${since}`}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {heart && !pulse.late && (markets.length === 0 ? <p className={styles.empty}>No market is open.</p> : (
        <div className={table.wrap}>
          <table className={table.table}>
            <caption className={styles.caption}>Each open market over the last 10 seconds. Delays are upper bounds, within 10%.</caption>
            <thead>
              <tr>
                <th>Market</th>
                <th className={table.num}>Frames a second</th>
                <th className={table.num}>Exchange to us, median</th>
                <th className={table.num}>99 in 100 within</th>
                <th className={table.num}>Longest</th>
                <th className={table.num}>Wait in our queue, 99 in 100</th>
                <th className={table.num}>Last frame</th>
                <th>Median, last minute</th>
              </tr>
            </thead>
            <tbody>
              {markets.map(([name, p]) => {
                const line = p.history.filter((v): v is number => v !== null)
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td className={table.num}>{p.frames_s}</td>
                    <td className={table.num}>{seconds(p.p50_s)}</td>
                    <td className={table.num}>{seconds(p.p99_s)}</td>
                    <td className={table.num}>{seconds(p.max_s)}</td>
                    <td className={table.num}>{seconds(p.queue_p99_s)}</td>
                    <td className={table.num}>{`${p.silent_s.toFixed(1)} s ago`}</td>
                    <td className={styles.delay}>
                      <Sparkline values={line} width={72} height={18} label={line.length > 1 ? `median delay over the last minute, from ${seconds(line[0])} to ${seconds(line.at(-1))}` : undefined} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
      {checks.length > 0 && (
        <>
          <p className={styles.empty}>{`The day's checks, updated every 10 seconds. Today: ${checks.filter((c) => c.passed === true).length} of ${checks.length} pass.`}</p>
          <ul className={styles.checks}>
            {checks.map((c) => (
              <li key={c.name}>
                <Chip tone={c.passed === null ? 'muted' : c.passed ? 'up' : 'down'}>{c.passed === null ? 'WAIT' : c.passed ? 'PASS' : 'FAIL'}</Chip>
                <span>
                  {c.name}
                  <span className={styles.source}>{` · ${c.detail}`}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {heart && heart.log.length > 0 && (
        <details className={styles.rules}>
          <summary>{`Alerts opened today (${heart.log.length})`}</summary>
          <ul>
            {heart.log.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <dl className={styles.figures}>
        <Figure label="Markets with a bar last minute">{flow.instruments_last_minute}</Figure>
        <Figure label="News sources">{`${sources.length - stale.length} of ${sources.length} answering`}</Figure>
      </dl>
      {stale.length > 0 && (
        <p className={styles.staleList}>Stale: {stale.map((s) => `${s.source}${s.detail ? ` (${s.detail})` : ''}`).join(', ')}</p>
      )}
      <details className={styles.rules}>
        <summary>Every source</summary>
        <ul>
          {flow.sources.map((s) => (
            <li key={s.source}>
              <span>{s.source}</span>
              <span className={styles.source}>{`${s.stale ? 'stale' : 'fresh'} · last input ${clock(s.last)}${s.detail ? ` · ${s.detail}` : ''}`}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

/** Each step a price takes from the exchange to an agent, while the data engine is alive. */
function Path({ board, pulse }: { board: Board; pulse: PulseState }) {
  const { heart } = pulse
  return (
    <div className={styles.flow}>
      {!heart || pulse.late ? <PulseLine pulse={pulse} />
        : heart.inside ? <Inside view={heart.inside} agents={board.agents} />
        : <p className={styles.empty}>This run does not send the detailed view.</p>}
    </div>
  )
}

function MarketNow({ flow }: { flow: Board['flow'] }) {
  const m = flow.market
  return (
    <section aria-label="The market now" className={styles.flow}>
      <h3 className={styles.sub}>The market now</h3>
      <dl className={styles.figures}>
        <Figure label="India VIX">{m?.vix == null ? MISSING : `${m.vix}${m.vix_change == null ? '' : ` (${percent(m.vix_change)})`}`}</Figure>
        <Figure label="NIFTY" signed={m?.nifty_change ?? undefined}>{percent(m?.nifty_change)}</Figure>
        <Figure label="Advances / declines">{m ? `${m.advances} / ${m.declines}` : MISSING}</Figure>
        <Figure label="NIFTY ATM IV, front expiry">{m?.nifty_atm_iv == null ? MISSING : `${(m.nifty_atm_iv * 100).toFixed(1)}%`}</Figure>
        {Object.entries(flow.world ?? {}).map(([name, [last, move]]) => (
          <Figure key={name} label={name} signed={move}>{`${last} (${percent(move)})`}</Figure>
        ))}
      </dl>
    </section>
  )
}

function News({ items, read }: { items: NewsItem[]; read?: number }) {
  return (
    <div className={styles.flow}>
      <p className={styles.empty}>{`${read ?? MISSING} items read since the run started; shown are those linked to a tradable market, or major.`}</p>
      {items.length === 0 ? <p className={styles.empty}>None yet.</p> : (
        <ol className={styles.journal}>
          {items.slice(0, NEWS_MAX).map((n, i) => (
            <li key={`${n.link}-${i}`}>
              <time>{clock(n.at)}</time>
              <span>
                {webLink(n.link) ? <a href={webLink(n.link)?.href} target="_blank" rel="noopener noreferrer">{n.title}</a> : n.title}
                <span className={styles.source}>
                  {` ${n.source}${n.published ? ` · published ${clock(n.published)}` : ''} · ${n.category}${n.names.length ? ` · ${n.names.slice(0, 4).join(', ')}` : ''} · size ${n.size}${n.direction ? ` ${arrow(n.direction)}` : ''}${n.confirmed ? ' · confirmed' : ''}${n.tone ? ` · ${describeTone(n.tone)}` : ''}`}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

// Lateness is judged when the board arrives, so a render never reads the clock.
async function load() {
  const board = await fetchBoard()
  return board && { board, late: Date.now() - Date.parse(board.at) > STALE_MS }
}

async function loadHeart() {
  const heart = await fetchHeart()
  return heart && { heart, late: Date.now() - Date.parse(heart.at) > HEART_LATE_MS }
}

type Tab = 'agent' | 'health' | 'path' | 'news'
const TABS = [{ value: 'agent', label: 'Agent' }, { value: 'health', label: 'Market data health' }, { value: 'path', label: 'Exchange to agent' }, { value: 'news', label: 'News' }] as const

/** The three accounts and the market on the left; on the right the chosen one, and the data and news they trade on. */
export function LegendAgents() {
  const answer = useRequest('legend-board', load, REFRESH_MS)
  const data = answer.data === undefined ? undefined : (answer.data?.board ?? null)
  const late = answer.data?.late ?? false
  const beat = useRequest('legend-heart', loadHeart, HEART_MS)
  const pulse = { heart: beat.data === undefined ? undefined : (beat.data?.heart ?? null), late: beat.data?.late ?? false, failed: beat.failed, retry: beat.retry, boardLive: !late }
  const [picked, setPicked] = useState<string>()
  const [tab, setTab] = useState<Tab>('agent')
  const agent = data?.agents.find((a) => a.id === picked) ?? data?.agents.find((a) => a.trading) ?? data?.agents[0]
  return (
    <section className={screen.columns} data-detail={data ? '' : undefined} aria-label="Rule-based agents">
      <div className={`${screen.panel} ${styles.list}`}>
        <header className={styles.head}>
          <h2>Rule-based agents</h2>
          {data && (late ? <Chip tone="muted">{`Not updated since ${clock(data.at)}`}</Chip> : <Chip tone="aurora">{`Live · ${clock(data.at)}`}</Chip>)}
        </header>
        <p className={styles.plan}>
          Three paper accounts that trade published rules from famous traders' books. A rule trades only after it passed a test, with charges and slippage, on years it was not chosen on. Without one, the account sits out and shows why.
        </p>
        {answer.failed && <ErrorState message="Could not load the rule-based agents." onRetry={answer.retry} />}
        {!answer.failed && data === undefined && <Skeleton rows={3} />}
        {data === null && <p className={styles.empty}>Paper trading starts at 08:20 on market days.</p>}
        {data && (
          <>
            <table className={`${table.table} ${screen.table}`} aria-label="Rule-based accounts">
              <thead><tr><th scope="col">Account</th><th scope="col" className={table.num}>Own money</th><th scope="col" className={table.num}>Today</th><th scope="col">State</th></tr></thead>
              <tbody>
                {data.agents.map((a) => (
                  <tr key={a.id} aria-selected={a === agent} onClick={() => { setPicked(a.id); setTab('agent') }}>
                    <td><button type="button" className={screen.pick}>{a.title}</button></td>
                    <td className={table.num}>{rupees(a.capital)}</td>
                    <td className={table.num} data-sign={sign(a.today)}>{change(a.today)}</td>
                    <td>{a.trading ? 'Trading' : 'Sitting out'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <MarketNow flow={data.flow} />
          </>
        )}
      </div>
      {data && (
        <div className={`${screen.panel} ${styles.side}`}>
          <div className={screen.panelHead}><Tabs label="Rule-based details" tabs={TABS} value={tab} onChange={setTab} /></div>
          <div className={styles.reading} tabIndex={0}>
            {tab === 'agent' && agent && <Agent agent={agent} />}
            {tab === 'health' && <Heart board={data} pulse={pulse} />}
            {tab === 'path' && <Path board={data} pulse={pulse} />}
            {tab === 'news' && <News items={data.news} read={data.news_read} />}
          </div>
        </div>
      )}
    </section>
  )
}
