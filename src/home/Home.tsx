// Classic's first screen (`/`): what matters today at a glance, in the landing's language. The hero carries the day's
// one number from the Morning Edge; under it, quietly, the top picks, the agents' paper trading, the person's credits
// and a way into every service. Every figure is the engine's.

import { ArrowRight } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { lastsLine, planLine, walletOpen } from '../billing/Wallet.tsx'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { ProLock } from '../components/ProLock.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import type { EdgeDay, EdgeLive, EdgePick, SessionScore } from '../data/contract.ts'
import { useIstDay, useValue } from '../data/live.ts'
import { fetchEdge, fetchEdgeLive, fetchTrackRecord } from '../data/models.ts'
import { billing, useFeature } from '../data/platform.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { fetchAgentAccounts, fetchAgents } from '../data/trading.ts'
import { agentTotals, isSenior } from '../agent/describe.ts'
import { useRequest } from '../data/useRequest.ts'
import { arrow, formatBps, formatMoney, formatMoneyChange, formatPercent, formatQty, formatSession, formatShare, MISSING, sessionWeekday } from '../format.ts'
import { EDGE_LISTS, headline, istToday, picksCount, STATUS_CHIP, statusLine } from '../predictions/describe.ts'
import { mode } from '../shell/mode.ts'
import { shortName } from '../terminal/Watchlist.tsx'
import styles from './Home.module.css'

const EDGE_MS = 60_000
const LIVE_MS = 30_000
const AGENTS_MS = 15_000
const SHOWN = 5

const SERVICES = [
  { to: '/research', name: 'Research Desk', line: 'Ask about any NSE stock. Every figure in an answer is checked against NSE data.' },
  { to: '/strategies', name: 'Strategy Builder', line: 'Write a trading rule in plain words and test it on past prices, after charges.' },
  { to: '/trades', name: 'Trade check', line: "Upload your broker's tradebook and see what your habits cost you." },
  { to: '/predictions', name: 'Morning Edge', line: "Each morning's likely leaders and laggards, and how they are doing." },
  { to: '/live-trading', name: 'Senior Trader', line: 'Our AI trader runs its own paper book, and every move carries a ticket with its reason.' },
  { to: '/predictions/history', name: 'History', line: 'Every past session of the Morning Edge after charges, one square a day.' },
  { to: '/track-record', name: 'Track record', line: 'Backtest and live results side by side, never added together.' },
  { to: '/cockpit', name: 'Cockpit', line: 'Paper trading on one screen: watchlist, chart, order ticket and positions.' },
] as const

/** `/`: Home in Classic; Cockpit opens its terminal instead. */
export function Home() {
  if (useValue(mode) === 'cockpit') return <Navigate to="/cockpit" replace />
  return <Today />
}

function Today() {
  const today = istToday(useIstDay())
  const edge = useRequest('home-edge', () => fetchEdge(null), EDGE_MS)
  const record = useRequest('home-record', fetchTrackRecord)
  const day = edge.data ?? undefined
  const official = day && record.data?.edge.bySession.find((s) => s.session === day.session)
  const allowed = useFeature('fullPredictions')
  // Only today's unofficial score is live, and only a plan with it is asked (contract section 9).
  const liveSession = day?.call && !official && day.session === today && allowed ? day.session : undefined
  const live = useRequest(liveSession ? `home-live|${liveSession}` : undefined, () => fetchEdgeLive(liveSession ?? ''), LIVE_MS).data
  const scored = liveSession && live?.state === 'ready' && live.live.waiting === undefined ? live.live : undefined
  return (
    <div className={styles.page}>
      {day ? <DayHero day={day} today={today} official={official} live={scored} /> : <Hero label="Today" title="Today on PolarBear" />}
      <div className={styles.today}>
        <section aria-label="Today's picks" className={styles.picks}>
          {day?.call ? (
            <Picks day={day} live={scored} />
          ) : edge.failed ? (
            <ErrorState message="Could not load the Morning Edge." onRetry={edge.retry} />
          ) : edge.data === undefined ? (
            <Skeleton rows={6} />
          ) : (
            <p className={styles.quiet}>No lists to show. <Link to="/predictions">Open the Morning Edge</Link></p>
          )}
        </section>
        <div className={styles.aside}>
          <AgentsToday />
          <YourCredits />
        </div>
      </div>
      <Services />
    </div>
  )
}

/** The page's one bold moment: the session's score once there is one, else how many picks it made. */
function DayHero({ day, today, official, live }: { day: EdgeDay; today: string; official?: SessionScore; live?: EdgeLive }) {
  const chip = STATUS_CHIP[day.status]
  const { figure, words } = headline(day, official, live, today)
  const call = day.call
  const kicker = (
    <>
      <span>
        {day.session === today ? 'Today' : sessionWeekday(day.session)}, {formatSession(day.session)}
      </span>
      <Chip tone={chip.tone}>{chip.label}</Chip>
      <span>{statusLine(day)}</span>
    </>
  )
  if (figure !== undefined) {
    const title = day.session === today ? "Today's Morning Edge" : `${sessionWeekday(day.session)}'s Morning Edge`
    return (
      <Hero label="Today" kicker={kicker} title={title} figure={<HeroFigure value={formatBps(figure)} sign={Math.sign(figure)} words={words} />} />
    )
  }
  const picks = call && picksCount(call)
  return (
    <Hero
      label="Today"
      kicker={kicker}
      title={words}
      figure={picks && <HeroFigure value={formatQty(picks.total)} words={`${picks.words} Our models' predictions, not advice.`} />}
    />
  )
}

function Pick({ pick, rank, live }: { pick: EdgePick; rank: number; live?: EdgeLive }) {
  const info = useSymbolInfo(pick.symbol)
  const move = live?.byPick.find((p) => p.symbol === pick.symbol)?.move ?? undefined
  return (
    <li className={styles.pick} style={{ '--i': rank } as CSSProperties}>
      <span className={styles.rank}>{rank}</span>
      <Link to={`/predictions/${encodeURIComponent(pick.symbol)}`} className={styles.symbol}>{pick.symbol}</Link>
      <span className={styles.name}>{info ? shortName(info.name) : ' '}</span>
      <span className={styles.chance}>{formatShare(pick.chance)}</span>
      {live && (
        <span className={styles.move} data-sign={move === undefined ? undefined : Math.sign(move)} data-move>
          {move === undefined ? MISSING : `${arrow(move)} ${formatPercent(move * 100)}`}
        </span>
      )}
    </li>
  )
}

function Picks({ day, live }: { day: EdgeDay; live?: EdgeLive }) {
  const call = day.call!
  const locked = (call.lockedBuy ?? 0) + (call.lockedSell ?? 0)
  const total = call.buy.length + call.sell.length + locked
  return (
    <>
      <div className={styles.pair}>
        {(['buy', 'sell'] as const).map((side) => (
          <div key={side} className={styles.side} data-list={side}>
            <h2 className={styles.sideTitle}>
              {EDGE_LISTS[side].title} <span>{EDGE_LISTS[side].subtitle}</span>
            </h2>
            <p className={styles.head} aria-hidden="true">
              <span>Chance to beat the 500</span>
              {live && <span>Since the open</span>}
            </p>
            <ol className={styles.list} aria-label={EDGE_LISTS[side].title}>
              {call[side].slice(0, SHOWN).map((pick, i) => <Pick key={pick.symbol} pick={pick} rank={i + 1} live={live} />)}
            </ol>
          </div>
        ))}
      </div>
      {locked > 0 ? (
        <ProLock what={`${formatQty(locked)} more picks today, with their chances`} detail="Pro shows every pick on both lists, and scores them live through the session." />
      ) : (
        <Link to="/predictions" className={styles.more}>
          See all {formatQty(total)} picks<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </Link>
      )}
    </>
  )
}

/**
 * Today's paper trading for whoever may watch it live; everyone else sees what Pro holds, from the list of agents alone,
 * so Home never asks for what the plan would refuse (D-63). The Morning Edge agents and the Senior Trader trade
 * different books, so each has its own day and they are never added together.
 */
function AgentsToday() {
  const list = useRequest('home-agent-list', fetchAgents)
  const watches = list.data && (list.data.editable || list.data.public)
  const board = useRequest(watches ? 'home-agents' : undefined, fetchAgentAccounts, AGENTS_MS).data
  return (
    <section aria-label="Live AI trading" className={styles.block}>
      <div className={styles.blockHead}>
        <h2>Live AI trading</h2>
        <Chip tone="warn">Paper trading</Chip>
      </div>
      {list.failed ? (
        <p className={styles.quiet}>Could not load the agents.</p>
      ) : list.data && !watches ? (
        <>
          <p className={styles.line}>Our {formatQty(list.data.items.filter((a) => !isSenior(a.id)).length)} AI agents trade the Morning Edge picks on paper money every trading day.</p>
          <ProLock what="Watch them trade live" detail="Every order as it happens, with its reason, and the day's profit or loss after charges." />
          <SeniorDay slots={list.data.items.filter((a) => isSenior(a.id)).length} />
        </>
      ) : board === undefined ? (
        <Skeleton rows={3} />
      ) : board.state === 'ready' ? (
        <>
          <AgentsDay totals={agentTotals(board.accounts.items.filter((a) => !isSenior(a.agentId)))} />
          <SeniorDay slots={board.accounts.items.filter((a) => isSenior(a.agentId)).length} totals={agentTotals(board.accounts.items.filter((a) => isSenior(a.agentId)))} />
        </>
      ) : (
        <p className={styles.quiet}>{board.state === 'missing' ? 'Live numbers are not available yet.' : 'Could not load the agents. Trying again in 15 s.'}</p>
      )}
    </section>
  )
}

function AgentsDay({ totals }: { totals: ReturnType<typeof agentTotals> }) {
  if (totals.placed === 0) {
    return (
      <>
        <p className={styles.line}>No paper orders yet today from our {formatQty(totals.agents)} agents.</p>
        <Link to="/predictions/in-action" className={styles.more}>Open Predictions in action<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>
      </>
    )
  }
  return (
    <>
      <p className={styles.pnl} data-sign={Math.sign(totals.dayPnl)}>
        {arrow(totals.dayPnl)} {formatMoneyChange(totals.dayPnl)}
      </p>
      <p className={styles.line}>
        Today across {formatQty(totals.agents)} agents, after {formatMoney(totals.charges)} of charges. {formatQty(totals.placed)} paper orders, {formatQty(totals.filled)} filled.
      </p>
      <Link to="/predictions/in-action" className={styles.more}>Watch them live<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>
    </>
  )
}

/** The Senior Trader's own day, apart from the Morning Edge agents', or for a plan that may not watch it, what it is. */
function SeniorDay({ slots, totals }: { slots: number; totals?: ReturnType<typeof agentTotals> }) {
  if (slots === 0) return null
  let line: ReactNode = `The Senior Trader runs its own paper book on ${formatQty(slots)} slots.`
  if (totals && totals.placed === 0) line = `No paper orders yet today across its ${formatQty(slots)} slots.`
  else if (totals) {
    line = (
      <>
        <strong data-sign={Math.sign(totals.dayPnl)}>{arrow(totals.dayPnl)} {formatMoneyChange(totals.dayPnl)}</strong> today across its {formatQty(slots)} slots,
        after {formatMoney(totals.charges)} of charges.
      </>
    )
  }
  return (
    <section aria-label="Senior Trader" className={styles.senior}>
      <h3>Senior Trader</h3>
      <p className={styles.line}>{line}</p>
      <Link to="/live-trading" className={styles.more}>Watch the Senior Trader<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>
    </section>
  )
}

/** The balance, the plan and how long the credits last; what any one service costs is never shown (D-69). */
function YourCredits() {
  const wallet = useValue(billing)
  if (wallet === null) return null
  return (
    <section aria-label="Your credits" className={styles.block}>
      <div className={styles.blockHead}>
        <h2>Your credits</h2>
        {wallet && <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{wallet.plans.find((p) => p.id === wallet.plan)?.name ?? wallet.plan}</Chip>}
      </div>
      <p className={styles.balance}>
        {wallet ? formatQty(wallet.balance) : MISSING} <span>credits</span>
      </p>
      {wallet && (
        <>
          <p className={styles.line}>{wallet.trialPending ? 'Your free credits wait for a phone check.' : (lastsLine(wallet.runsOutAt) ?? planLine(wallet))}</p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => walletOpen.set(true)}>{wallet.trialPending ? 'Claim your free credits' : 'Open your wallet'}</Button>
            {wallet.plan === 'free' && <Link to="/pricing" className={styles.more}>See Pro<ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" /></Link>}
          </div>
        </>
      )}
    </section>
  )
}

function Services() {
  return (
    <nav aria-label="Services" className={styles.services}>
      <h2 className={styles.servicesTitle}>Everything PolarBear does</h2>
      <ul className={styles.serviceList}>
        {SERVICES.map((s) => (
          <li key={s.to}>
            <Link to={s.to} className={styles.service}>
              <span className={styles.serviceName}>{s.name}</span>
              <span className={styles.serviceLine}>{s.line}</span>
              <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" className={styles.serviceArrow} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
