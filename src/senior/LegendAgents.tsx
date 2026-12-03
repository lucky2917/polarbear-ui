// The legend agents on paper: three accounts that trade only rules a test on unseen years passed, each with what it
// is waiting for, what it did and the evidence behind it, then the data that feeds them and the news it picked up.

import type { ReactNode } from 'react'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatMoney, formatMoneyChange, formatTime, MISSING } from '../format.ts'
import { webLink } from '../research/describe.ts'
import { describeLine, fetchBoard, STALE_MS, type AgentView, type Board, type NewsItem } from './legend.ts'
import styles from './LegendAgents.module.css'

const REFRESH_MS = 15_000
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
            <Figure label="Fills">{agent.fills ?? MISSING}</Figure>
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

function Flow({ board }: { board: Board }) {
  const { flow } = board
  const feed = flow.sources.find((s) => s.source === 'feed')
  const stale = flow.sources.filter((s) => s.stale)
  return (
    <div className={styles.flow}>
      <h3 className={styles.sub}>Data flow</h3>
      <dl className={styles.figures}>
        <Figure label="Market feed">{feed ? `${feed.stale ? 'stale' : 'live'} · ${feed.detail || MISSING}` : MISSING}</Figure>
        <Figure label="Markets with a bar last minute">{flow.instruments_last_minute}</Figure>
        <Figure label="India VIX">{flow.market?.vix ?? MISSING}</Figure>
        <Figure label="NIFTY" signed={flow.market?.nifty_change ?? undefined}>
          {flow.market?.nifty_change == null ? MISSING : `${flow.market.nifty_change.toFixed(2)}%`}
        </Figure>
        <Figure label="News sources">{`${flow.sources.length - stale.length} of ${flow.sources.length} fresh`}</Figure>
      </dl>
      {stale.length > 0 && (
        <p className={styles.staleList}>Stale: {stale.map((s) => `${s.source}${s.detail ? ` (${s.detail})` : ''}`).join(', ')}</p>
      )}
    </div>
  )
}

function News({ items, read }: { items: NewsItem[]; read?: number }) {
  return (
    <div className={styles.flow}>
      <h3 className={styles.sub}>News that names a market</h3>
      <p className={styles.empty}>{`${read ?? MISSING} items read since the run started; shown are those linked to a tradable market, or major.`}</p>
      {items.length === 0 ? <p className={styles.empty}>None yet.</p> : (
        <ol className={styles.journal}>
          {items.slice(0, NEWS_MAX).map((n, i) => (
            <li key={`${n.link}-${i}`}>
              <time>{clock(n.at)}</time>
              <span>
                {webLink(n.link) ? <a href={webLink(n.link)?.href} target="_blank" rel="noopener noreferrer">{n.title}</a> : n.title}
                <span className={styles.source}>
                  {` ${n.source} · ${n.category}${n.names.length ? ` · ${n.names.slice(0, 4).join(', ')}` : ''} · size ${n.size}${n.direction ? ` ${arrow(n.direction)}` : ''}${n.confirmed ? ' · confirmed' : ''}`}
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

export function LegendAgents() {
  const answer = useRequest('legend-board', load, REFRESH_MS)
  const board = { ...answer, data: answer.data === undefined ? undefined : (answer.data?.board ?? null) }
  const data = board.data
  const late = answer.data?.late ?? false
  return (
    <section className={styles.panel} aria-label="Legend agents">
      <header className={styles.head}>
        <h2>Legend agents</h2>
        <Chip tone="warn">Paper trading</Chip>
        {data && (late ? <Chip tone="muted">{`Not updated since ${clock(data.at)}`}</Chip> : <Chip tone="aurora">{`Live · ${clock(data.at)}`}</Chip>)}
      </header>
      <p className={styles.plan}>
        Three paper accounts. Each trades only rules from the legends' books that passed a test on years the rules were not chosen on, with charges and slippage; with none, it sits out and shows why.
      </p>
      {board.failed && <ErrorState message="Could not load the legend agents." onRetry={board.retry} />}
      {!board.failed && data === undefined && <Skeleton rows={3} />}
      {data === null && <p className={styles.empty}>The paper run starts at 08:20 on market days.</p>}
      {data && (
        <>
          <div className={styles.agents}>
            {data.agents.map((a) => <Agent key={a.id} agent={a} />)}
          </div>
          <Flow board={data} />
          <News items={data.news} read={data.news_read} />
        </>
      )}
    </section>
  )
}
