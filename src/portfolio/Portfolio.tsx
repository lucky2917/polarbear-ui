// UI-SPEC 7.6 Portfolio: the selected account's result in the head, what it holds on the left, and at its side its equity
// curve against NIFTY 50 over its sectors, risk limits, funds and the other paper accounts. Accounts, positions and
// holdings are live from the stream.

import { lazy, Suspense, useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { Modal } from '../components/Modal.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { selectAccount, useSelectedAccount } from '../data/accounts.ts'
import { ApiError } from '../data/api.ts'
import type { Account, LimitState, LimitUsage, Portfolio as PortfolioData, PortfolioRange, SectorWeight } from '../data/contract.ts'
import { accounts, holdings, istDayStart, positions, useAll, useDerived, useNow, useTopics } from '../data/live.ts'
import { fetchPortfolio, fetchTrades, resetAccount } from '../data/trading.ts'
import { useRequest, type RequestState } from '../data/useRequest.ts'
import { formatLimit, formatMoney, formatMoneyChange, formatMoneyCompact, formatPercent, formatQty, formatShare, MISSING } from '../format.ts'
import side from '../overview/SidePanel.module.css'
import { Fills } from '../trading/Fills.tsx'
import forms from '../trading/forms.module.css'
import { Loaded, Paged } from '../trading/Paged.tsx'
import { sparkPoints } from './curve.ts'
import { HoldingRows, PositionRows } from './Lists.tsx'
import styles from './Portfolio.module.css'

const EquityChart = lazy(() => import('./EquityChart.tsx'))

const RANGES = [
  { value: '1w', label: '1W' },
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
] as const

type List = 'positions' | 'holdings' | 'history'
type Detail = 'allocation' | 'limits' | 'funds' | 'accounts'

const LIMIT_CHIP: Record<LimitState, { tone: 'muted' | 'warn' | 'down'; label: string }> = {
  ok: { tone: 'muted', label: 'OK' },
  near: { tone: 'warn', label: 'Near' },
  blocked: { tone: 'down', label: 'Blocked' },
}

const ROWS = `${table.table} ${screen.table}`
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
    <table className={`${ROWS} ${screen.two}`} aria-label="Accounts">
      <thead>
        <tr>
          <th scope="col">Account</th>
          <th scope="col" className={table.num}>Equity</th>
          <th scope="col" className={table.num}>Total P&amp;L</th>
          <th scope="col" className={table.num} data-hide="phone">Win rate</th>
          <th scope="col" data-hide="small">Month</th>
        </tr>
      </thead>
      <tbody>
        {list.map((a) => (
          <tr key={a.id} aria-selected={a.id === selected} onClick={() => selectAccount(a.id)}>
            <td><button type="button" className={screen.pick}>{a.name}</button><small className={styles.profile}>{a.profile}</small></td>
            <td className={table.num}>{formatMoney(a.equity)}<small>from {formatMoneyCompact(a.startingCapital)}</small></td>
            <td className={table.num}>
              <span data-sign={Math.sign(a.totalPnl)}>{a.startingCapital > 0 ? formatPercent((a.totalPnl / a.startingCapital) * 100) : MISSING}</span>
              <small>{percentOf(a.maxDrawdownPct)} drawdown</small>
            </td>
            <td className={table.num} data-hide="phone">{a.winRatePct === undefined ? MISSING : percentOf(a.winRatePct)}<small>{formatQty(a.tradesTotal)} trades</small></td>
            <td data-hide="small"><Sparkline accountId={a.id} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Allocation({ weights }: { weights: SectorWeight[] }) {
  if (weights.length === 0) return <p className={screen.none}>Nothing held, so nothing to allocate.</p>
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
  if (limits.length === 0) return <p className={screen.none}>This account's profile sets no limits.</p>
  return (
    <ul className={styles.bars} aria-label="Risk limits">
      {limits.map((l) => {
        const used = l.limit > 0 ? (l.value / l.limit) * 100 : 0
        const chip = LIMIT_CHIP[l.state]
        return (
          <li key={l.id}>
            <span className={styles.barName}>{l.name} {l.state !== 'ok' && <Chip tone={chip.tone}>{chip.label}</Chip>}</span>
            <span className={styles.barValue}>{formatLimit(l.value, l.unit)} <small>of {formatLimit(l.limit, l.unit)}</small></span>
            <span className={styles.track} data-state={l.state}>
              <span className={styles.fill} style={{ width: `${Math.min(100, used)}%` }} />
            </span>
          </li>
        )
      })}
    </ul>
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
      <dl className={side.facts}>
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
      {(items) => <Fills trades={items} today={today} />}
    </Paged>
  )
}

function Curve({ account, range, onRange, portfolio }: { account: Account; range: PortfolioRange; onRange: (range: PortfolioRange) => void; portfolio: RequestState<PortfolioData> }) {
  return (
    <section className={screen.panel} aria-label="Equity curve">
      <div className={styles.curveHead}>
        <h2>Equity curve</h2>
        <span className={styles.legend} data-series="equity">{account.name}</span>
        <span className={styles.legend} data-series="nifty">NIFTY 50</span>
        <span className={styles.range}><Segmented label="Range" options={RANGES} value={range} onChange={onRange} /></span>
      </div>
      <div className={styles.curve}>
        <Loaded request={portfolio} failed="Could not load the equity curve.">
          {(p) =>
            p.equity.length === 0 ? (
              <p className={styles.quiet}>No equity history yet. The curve starts after the account's first session.</p>
            ) : (
              <Suspense>
                <EquityChart equity={p.equity} nifty={p.nifty} />
              </Suspense>
            )
          }
        </Loaded>
      </div>
    </section>
  )
}

function Body({ account }: { account: Account }) {
  const [range, setRange] = useState<PortfolioRange>('1m')
  const portfolio = useRequest(`${account.id}|${range}`, () => fetchPortfolio(account.id, range))
  const held = useDerived(holdings, (l) => l.filter((h) => h.accountId === account.id).length)
  const open = useDerived(positions, (l) => l.filter((p) => p.accountId === account.id && p.qty !== 0).length)
  const several = useDerived(accounts, (l) => l.length)
  // The list opens on what the account has: today's positions, or what it holds overnight.
  const [picked, setPicked] = useState<List>()
  const list = picked ?? (open === 0 && held > 0 ? 'holdings' : 'positions')
  const [detail, setDetail] = useState<Detail>('allocation')
  // Live prices for what the account holds, so P&L and weights move with the market.
  const ofAccount = (l: { accountId: string; symbol: string }[]) => l.filter((x) => x.accountId === account.id).map((x) => x.symbol).join(',')
  const symbols = `${useDerived(positions, ofAccount)},${useDerived(holdings, ofAccount)}`
  useTopics([...new Set(symbols.split(',').filter(Boolean))].sort().map((s) => `quote:${s}`))

  return (
    <div className={screen.columns} data-detail="">
      <section className={screen.panel} aria-label="What it holds">
        <div className={screen.panelHead}>
          <Tabs
            label="What it holds"
            value={list}
            onChange={setPicked}
            tabs={[
              { value: 'positions', label: 'Positions', count: open || undefined },
              { value: 'holdings', label: 'Holdings', count: held || undefined },
              { value: 'history', label: 'Trade history' },
            ]}
          />
        </div>
        <div key={list} className={`${screen.body} ${styles.list}`} tabIndex={0}>
          {list === 'positions' && <PositionRows accountId={account.id} />}
          {list === 'holdings' && <HoldingRows accountId={account.id} equity={account.equity} />}
          {list === 'history' && <TradeHistory accountId={account.id} />}
        </div>
      </section>
      <div className={screen.detail}>
        <Curve account={account} range={range} onRange={setRange} portfolio={portfolio} />
        <section className={screen.panel} aria-label="Account details">
          <div className={screen.panelHead}>
            <Tabs
              label="Account details"
              value={detail}
              onChange={setDetail}
              tabs={[
                { value: 'allocation', label: 'Sectors' },
                { value: 'limits', label: 'Risk limits' },
                { value: 'funds', label: 'Funds' },
                { value: 'accounts', label: 'Accounts', count: several },
              ]}
            />
          </div>
          <div key={detail} className={`${screen.body} ${styles.detail}`} tabIndex={0}>
            {detail === 'allocation' && <Loaded request={portfolio} failed="Could not load the allocation.">{(p) => <Allocation weights={p.allocation} />}</Loaded>}
            {detail === 'limits' && <Loaded request={portfolio} failed="Could not load the risk limits.">{(p) => <Limits limits={p.limits} />}</Loaded>}
            {detail === 'funds' && <Funds account={account} onReset={portfolio.retry} />}
            {detail === 'accounts' && <AccountsTable selected={account.id} />}
          </div>
        </section>
      </div>
    </div>
  )
}

export function Portfolio() {
  const a = useSelectedAccount()
  return (
    <div className={screen.screen}>
      <Hero
        label="Portfolio"
        title="Portfolio"
        figure={a && <HeroFigure value={formatMoneyChange(a.totalPnl)} sign={Math.sign(a.totalPnl)} words={`on ${a.name}, from ${formatMoneyCompact(a.startingCapital)} of paper money`} />}
        figures={
          a && (
            <>
              <Figure label="Equity" note={`${formatMoneyCompact(a.cash)} in cash`}>{formatMoney(a.equity)}</Figure>
              <Figure label="Today" note={`${formatMoney(a.chargesToday)} charges`} tone={Math.sign(a.dayPnl)}>{formatMoneyChange(a.dayPnl)}</Figure>
              <Figure label="Exposure" note="of the equity">{percentOf(a.exposurePct)}</Figure>
              <Figure label="Max drawdown" note="from its peak">{percentOf(a.maxDrawdownPct)}</Figure>
              <Figure label="Win rate" note={`${formatQty(a.tradesTotal)} ${a.tradesTotal === 1 ? 'trade' : 'trades'}`}>{a.winRatePct === undefined ? MISSING : percentOf(a.winRatePct)}</Figure>
            </>
          )
        }
        lede="What the account holds now, how its equity moved against the NIFTY 50, and how close it is to its risk limits."
      />
      {a ? <Body account={a} /> : <p className={screen.none}>No paper account yet. Open one from the account menu in the top bar.</p>}
    </div>
  )
}
