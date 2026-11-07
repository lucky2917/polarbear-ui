// UI-SPEC 7.6 Portfolio: the selected account's result in the hero, every paper account side by side, then its metrics,
// equity curve against NIFTY 50, sector allocation, and its holdings, positions, funds, risk
// limits and trade history. Accounts, positions and holdings are live from the stream.

import { lazy, Suspense, useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { Modal } from '../components/Modal.tsx'
import { Segmented } from '../components/Segmented.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { selectAccount, useSelectedAccount } from '../data/accounts.ts'
import { ApiError } from '../data/api.ts'
import type { Account, LimitState, LimitUsage, PortfolioRange, SectorWeight } from '../data/contract.ts'
import { accounts, holdings, istDayStart, positions, useAll, useDerived, useNow, useTopics } from '../data/live.ts'
import { fetchPortfolio, fetchTrades, resetAccount } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatLimit, formatMoney, formatMoneyChange, formatMoneyCompact, formatPercent, formatQty, formatShare, MISSING } from '../format.ts'
import forms from '../trading/forms.module.css'
import { HoldingsTable } from '../trading/HoldingsTable.tsx'
import { openable } from '../trading/OrdersTable.tsx'
import { Loaded, Paged } from '../trading/Paged.tsx'
import { PositionsTable } from '../trading/PositionsTable.tsx'
import { TradesTable } from '../trading/TradesTable.tsx'
import { sparkPoints } from './curve.ts'
import styles from './Portfolio.module.css'

const EquityChart = lazy(() => import('./EquityChart.tsx'))

const RANGES = [
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
] as const

type Tab = 'holdings' | 'positions' | 'funds' | 'limits' | 'history'

const TABS = [
  { value: 'holdings', label: 'Holdings' },
  { value: 'positions', label: 'Positions' },
  { value: 'funds', label: 'Funds' },
  { value: 'limits', label: 'Risk limits' },
  { value: 'history', label: 'Trade history' },
] as const

const LIMIT_CHIP: Record<LimitState, { tone: 'muted' | 'warn' | 'down'; label: string }> = {
  ok: { tone: 'muted', label: 'OK' },
  near: { tone: 'warn', label: 'Near' },
  blocked: { tone: 'down', label: 'Blocked' },
}

const SPARK = { width: 60, height: 20 }

/** Percents the engine sends as 0 to 100, shown without a sign. */
const percentOf = (pct: number) => formatShare(pct / 100, 2)

function Sparkline({ accountId }: { accountId: string }) {
  const curve = useRequest(accountId, () => fetchPortfolio(accountId, '1m'))
  const values = curve.data?.equity.map((p) => p.value) ?? []
  const points = sparkPoints(values, SPARK.width, SPARK.height)
  if (!points) return curve.data || curve.failed ? MISSING : null
  return (
    <svg
      className={styles.spark}
      width={SPARK.width}
      height={SPARK.height}
      viewBox={`0 0 ${SPARK.width} ${SPARK.height}`}
      data-sign={Math.sign(values[values.length - 1] - values[0])}
      role="img"
      aria-label="Equity over the last month"
    >
      <polyline points={points} />
    </svg>
  )
}

function AccountsTable({ selected }: { selected: string }) {
  const list = useAll(accounts)
  return (
    <div className={table.wrap}>
      <table className={`${table.table} ${styles.accounts}`} aria-label="Accounts">
        <thead>
          <tr>
            <th>Name</th>
            <th>Profile</th>
            <th className={table.num}>Starting capital</th>
            <th className={table.num}>Equity</th>
            <th className={table.num}>Total P&amp;L</th>
            <th className={table.num}>Max drawdown</th>
            <th className={table.num}>Trades</th>
            <th className={table.num}>Win rate</th>
            <th>1M</th>
          </tr>
        </thead>
        <tbody>
          {list.map((a) => {
            const totalPct = a.startingCapital > 0 ? (a.totalPnl / a.startingCapital) * 100 : undefined
            return (
              <tr key={a.id} aria-current={a.id === selected || undefined} {...openable(() => selectAccount(a.id))}>
                <td>{a.name}</td>
                <td className={styles.profile}>{a.profile}</td>
                <td className={table.num}>{formatMoneyCompact(a.startingCapital)}</td>
                <td className={table.num}>{formatMoney(a.equity)}</td>
                <td className={table.num} data-sign={Math.sign(a.totalPnl)}>{totalPct === undefined ? MISSING : formatPercent(totalPct)}</td>
                <td className={table.num}>{percentOf(a.maxDrawdownPct)}</td>
                <td className={table.num}>{formatQty(a.tradesTotal)}</td>
                <td className={table.num}>{a.winRatePct === undefined ? MISSING : percentOf(a.winRatePct)}</td>
                <td><Sparkline accountId={a.id} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Tiles({ account: a }: { account: Account }) {
  const tiles = [
    { label: 'Equity', value: formatMoney(a.equity) },
    { label: 'Cash', value: formatMoney(a.cash) },
    { label: 'Day P&L', value: formatMoneyChange(a.dayPnl), sign: Math.sign(a.dayPnl) },
    { label: 'Total P&L', value: formatMoneyChange(a.totalPnl), sign: Math.sign(a.totalPnl) },
    { label: 'Exposure', value: percentOf(a.exposurePct) },
    { label: 'Max drawdown', value: percentOf(a.maxDrawdownPct) },
  ]
  return (
    <dl className={styles.tiles} aria-label="Account metrics">
      {tiles.map((t) => (
        <div key={t.label} className={styles.tile}>
          <dt>{t.label}</dt>
          <dd data-sign={t.sign}>{t.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Allocation({ weights }: { weights: SectorWeight[] }) {
  if (weights.length === 0) return <p className={table.empty}>Nothing held, so nothing to allocate.</p>
  return (
    <ul className={styles.bars}>
      {[...weights].sort((a, b) => b.pct - a.pct).map((w) => (
        <li key={w.sector}>
          <span className={styles.barName}>{w.sector}</span>
          <span className={styles.barValue}>{percentOf(w.pct)}</span>
          <span className={styles.track}>
            <span className={styles.fill} style={{ width: `${Math.min(100, w.pct)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function Limits({ limits }: { limits: LimitUsage[] }) {
  if (limits.length === 0) return <p className={table.empty}>This account's profile sets no limits.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Risk limits">
        <thead>
          <tr>
            <th>Name</th>
            <th className={table.num}>Limit</th>
            <th className={table.num}>Current</th>
            <th>Usage</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {limits.map((l) => {
            const used = l.limit > 0 ? (l.value / l.limit) * 100 : 0
            const chip = LIMIT_CHIP[l.state]
            return (
              <tr key={l.id}>
                <td>{l.name}</td>
                <td className={table.num}>{formatLimit(l.limit, l.unit)}</td>
                <td className={table.num}>{formatLimit(l.value, l.unit)}</td>
                <td>
                  <span className={styles.usage}>
                    <span className={styles.track} data-state={l.state}>
                      <span className={styles.fill} style={{ width: `${Math.min(100, used)}%` }} />
                    </span>
                    <span className={styles.barValue}>{percentOf(used)}</span>
                  </span>
                </td>
                <td><Chip tone={chip.tone}>{chip.label}</Chip></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ResetForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await resetAccount(account.id)
      toast(`${account.name} is back to ${formatMoney(account.startingCapital)}`)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reset the account.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={forms.form} onSubmit={(e) => void submit(e)}>
      <p>
        This restores the starting capital of {formatMoney(account.startingCapital)} and clears every position, holding
        and trade in {account.name}. It cannot be undone.
      </p>
      <label className={forms.field}>
        <span className={forms.label}>Type {account.name} to confirm</span>
        <input className={forms.input} value={typed} autoFocus autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      </label>
      {error && <p role="alert" className={forms.error}>{error}</p>}
      <Button type="submit" variant="danger" disabled={busy || typed !== account.name}>Reset account</Button>
    </form>
  )
}

function Funds({ account: a, onReset }: { account: Account; onReset: () => void }) {
  const [resetting, setResetting] = useState(false)
  return (
    <div className={styles.funds}>
      <dl className={styles.fundList}>
        <div><dt>Starting capital</dt><dd>{formatMoney(a.startingCapital)}</dd></div>
        <div><dt>Cash</dt><dd>{formatMoney(a.cash)}</dd></div>
        <div><dt>Used margin</dt><dd>{formatMoney(a.usedMargin)}</dd></div>
        <div><dt>Available margin</dt><dd>{formatMoney(a.availableMargin)}</dd></div>
        <div><dt>Realised P&amp;L today</dt><dd data-sign={Math.sign(a.realisedPnlToday)}>{formatMoneyChange(a.realisedPnlToday)}</dd></div>
        <div><dt>Charges today</dt><dd>{formatMoney(a.chargesToday)}</dd></div>
      </dl>
      <div className={styles.reset}>
        <p>Reset restores the starting capital and clears positions, holdings and history.</p>
        <Button variant="danger" onClick={() => setResetting(true)}>Reset account</Button>
      </div>
      <Modal open={resetting} title={`Reset ${a.name}`} onClose={() => setResetting(false)}>
        <ResetForm
          account={a}
          onDone={() => {
            setResetting(false)
            onReset()
          }}
        />
      </Modal>
    </div>
  )
}

function TradeHistory({ accountId }: { accountId: string }) {
  const today = istDayStart(useNow())
  return (
    <Paged
      query={accountId}
      load={(cursor) => fetchTrades({ account: accountId, cursor })}
      empty="No trades yet. Fills from the order ticket show up here."
      failed="Could not load the trade history."
    >
      {(items) => <TradesTable trades={items} today={today} pnl />}
    </Paged>
  )
}

function Body({ account }: { account: Account }) {
  const [range, setRange] = useState<PortfolioRange>('1m')
  const [tab, setTab] = useState<Tab>('holdings')
  const portfolio = useRequest(`${account.id}|${range}`, () => fetchPortfolio(account.id, range))
  // Live prices for what the account holds, so P&L and weights move with the market.
  const ofAccount = (list: { accountId: string; symbol: string }[]) => list.filter((x) => x.accountId === account.id).map((x) => x.symbol).join(',')
  const held = `${useDerived(positions, ofAccount)},${useDerived(holdings, ofAccount)}`
  useTopics([...new Set(held.split(',').filter(Boolean))].sort().map((s) => `quote:${s}`))

  return (
    <>
      <section className={styles.panel} aria-label="Accounts">
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>Accounts</h2>
        </div>
        <AccountsTable selected={account.id} />
      </section>
      <Tiles account={account} />
      <div className={styles.curveRow}>
        <section className={styles.panel} aria-label="Equity curve">
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Equity curve</h2>
            <span className={styles.legend} data-series="equity">Equity</span>
            <span className={styles.legend} data-series="nifty">NIFTY 50, rebased</span>
            <div className={styles.range}>
              <Segmented label="Range" options={RANGES} value={range} onChange={setRange} />
            </div>
          </div>
          <div className={styles.curve}>
            <Loaded request={portfolio} failed="Could not load the equity curve.">
              {(p) =>
                p.equity.length === 0 ? (
                  <p className={table.empty}>No equity history yet.</p>
                ) : (
                  <Suspense fallback={<div className={styles.chart} />}>
                    <EquityChart equity={p.equity} nifty={p.nifty} />
                  </Suspense>
                )
              }
            </Loaded>
          </div>
        </section>
        <section className={styles.panel} aria-label="Allocation by sector">
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Allocation by sector</h2>
          </div>
          <Loaded request={portfolio} failed="Could not load the allocation.">
            {(p) => <Allocation weights={p.allocation} />}
          </Loaded>
        </section>
      </div>
      <section className={styles.panel} aria-label="Account details">
        <div className={styles.tabs}>
          <Tabs label="Account details" tabs={TABS} value={tab} onChange={setTab} />
        </div>
        {tab === 'holdings' && <HoldingsTable accountId={account.id} equity={account.equity} />}
        {tab === 'positions' && <PositionsTable accountId={account.id} />}
        {tab === 'funds' && <Funds account={account} onReset={portfolio.retry} />}
        {tab === 'limits' && (
          <Loaded request={portfolio} failed="Could not load the risk limits.">
            {(p) => <Limits limits={p.limits} />}
          </Loaded>
        )}
        {tab === 'history' && <TradeHistory accountId={account.id} />}
      </section>
    </>
  )
}

export function Portfolio() {
  const account = useSelectedAccount()
  return (
    <div className={styles.page}>
      <Hero
        label="Portfolio"
        title="Portfolio"
        figure={
          account && (
            <HeroFigure
              value={formatMoneyChange(account.totalPnl)}
              sign={Math.sign(account.totalPnl)}
              words={`on ${account.name} since it started with ${formatMoneyCompact(account.startingCapital)} of paper money.`}
            />
          )
        }
        lede="Every paper account side by side, then the chosen one's equity, holdings, positions, funds and risk limits."
      />
      <div className={styles.work}>
        {account ? (
          <Body account={account} />
        ) : (
          <p className={`${table.empty} ${styles.panel}`}>No paper account yet. Open one from the account menu in the top bar.</p>
        )}
      </div>
    </div>
  )
}
