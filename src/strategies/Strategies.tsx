// UI-SPEC 7.11 Strategy Builder: a person writes a trading rule, or has core's research brain draft
// one from an idea in English, and polarbear-core reads it back in plain English and backtests it on
// NSE data with every Indian charge. Ranges and limits are core's to check; its reason shows beside
// the form.

import { lazy, Suspense, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import type { StrategyReport, StrategyRule, StrategyTrade, StrategyYear, StressEpisode, TradeStats } from '../data/contract.ts'
import { backtestStrategy, checkStrategy, draftStrategy } from '../data/trading.ts'
import { formatBps, formatMoney, formatMoneyChange, formatPercent, formatPrice, formatQty, formatSession, formatShare, MISSING } from '../format.ts'
import forms from '../trading/forms.module.css'
import { BRAIN_TEXT, describeFailure, EXAMPLE_RULE, fromHundredths, toHundredths } from './describe.ts'
import styles from './Strategies.module.css'

const CurveChart = lazy(() => import('./CurveChart.tsx'))

const SIDES = [{ value: 'long', label: 'Long' }, { value: 'short', label: 'Short' }] as const
const PRODUCTS = [{ value: 'delivery', label: 'Delivery' }, { value: 'intraday', label: 'Intraday' }] as const
const UNIVERSE_STEP = 50
const PCT_STEP = 50
const LAKH_PAISE = 100_000 * 100
const MAX_IDEA = 1000

type Action = 'draft' | 'check' | 'backtest'
type Answer = { key: string; plain?: string; reason?: string }

const show = (value: number | undefined, format: (n: number) => string) => (value === undefined ? MISSING : format(value))
const sign = (value: number | undefined) => (value === undefined ? undefined : Math.sign(value))
const twoDecimals = (n: number) => n.toFixed(2)
const costBps = (n: number) => `${n.toFixed(1)} bps`

function Panel({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <section className={styles.panel} aria-label={title}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{title}</h2>
      </div>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  )
}

function StatsTable({ label, rows }: { label: string; rows: [string, TradeStats | undefined][] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label={label}>
        <thead>
          <tr>
            <th />
            <th className={table.num}>Trades</th>
            <th className={table.num}>Net a trade</th>
            <th className={table.num}>Gross</th>
            <th className={table.num}>Costs</th>
            <th className={table.num}>t</th>
            <th className={table.num}>Hit rate</th>
            <th className={table.num}>Avg win</th>
            <th className={table.num}>Avg loss</th>
            <th className={table.num}>Costs paid</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, s]) => (
            <tr key={name}>
              <td>{name}</td>
              <td className={table.num}>{show(s?.trades, formatQty)}</td>
              <td className={table.num} data-sign={sign(s?.netBps)}>{show(s?.netBps, formatBps)}</td>
              <td className={table.num}>{show(s?.grossBps, formatBps)}</td>
              <td className={table.num}>{show(s?.costBps, costBps)}</td>
              <td className={table.num}>{show(s?.t, twoDecimals)}</td>
              <td className={table.num}>{show(s?.hitRate, formatShare)}</td>
              <td className={table.num}>{show(s?.avgWinBps, formatBps)}</td>
              <td className={table.num}>{show(s?.avgLossBps, formatBps)}</td>
              <td className={table.num}>{show(s?.costsPaid, formatMoney)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function YearsTable({ years }: { years: StrategyYear[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Years">
        <thead>
          <tr>
            <th>Year</th>
            <th className={table.num}>Trades</th>
            <th className={table.num}>Net a trade</th>
            <th className={table.num}>Net</th>
          </tr>
        </thead>
        <tbody>
          {years.map((y) => (
            <tr key={y.year}>
              <td>{y.year}</td>
              <td className={table.num}>{formatQty(y.trades)}</td>
              <td className={table.num} data-sign={sign(y.netBps)}>{show(y.netBps, formatBps)}</td>
              <td className={table.num} data-sign={Math.sign(y.net)}>{formatMoneyChange(y.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function StressTable({ episodes }: { episodes: StressEpisode[] }) {
  if (episodes.length === 0) return <p className={table.empty}>No market fell 10% or more in the test period.</p>
  return (
    <div className={`${table.wrap} ${styles.stress}`}>
      <table className={table.table} aria-label="Stress episodes">
        <thead>
          <tr>
            <th>Market</th>
            <th>From</th>
            <th>To</th>
            <th className={table.num}>Market fall</th>
            <th className={table.num}>NIFTY 50</th>
            <th className={table.num}>Strategy</th>
            <th className={table.num}>Trades</th>
          </tr>
        </thead>
        <tbody>
          {episodes.map((e) => (
            <tr key={`${e.market}|${e.from}`}>
              <td>{e.market}</td>
              <td>{formatSession(e.from)}</td>
              <td>{formatSession(e.to)}</td>
              <td className={table.num}>{formatPercent(e.marketFallPct)}</td>
              <td className={table.num}>{show(e.niftyPct, formatPercent)}</td>
              <td className={table.num} data-sign={Math.sign(e.strategyReturnPct)}>{formatPercent(e.strategyReturnPct)}</td>
              <td className={table.num}>{formatQty(e.trades)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TradesTable({ trades }: { trades: StrategyTrade[] }) {
  if (trades.length === 0) return <p className={table.empty}>No trades.</p>
  return (
    <div className={`${table.wrap} ${styles.trades}`}>
      <table className={table.table} aria-label="Recent trades">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Side</th>
            <th>Entry day</th>
            <th>Exit day</th>
            <th className={table.num}>Qty</th>
            <th className={table.num}>Entry</th>
            <th className={table.num}>Exit</th>
            <th className={table.num}>Costs</th>
            <th className={table.num}>Net</th>
            <th className={table.num}>Net a trade</th>
            <th>Exit reason</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <tr key={`${t.symbol}|${t.entryDay}|${i}`}>
              <td>{t.symbol}</td>
              <td className={t.side === 'long' ? table.buy : table.sell}>{t.side === 'long' ? 'Long' : 'Short'}</td>
              <td>{formatSession(t.entryDay)}</td>
              <td>{formatSession(t.exitDay)}</td>
              <td className={table.num}>{formatQty(t.qty)}</td>
              <td className={table.num}>{formatPrice(t.entry)}</td>
              <td className={table.num}>{formatPrice(t.exit)}</td>
              <td className={table.num}>{formatMoney(t.costs)}</td>
              <td className={table.num} data-sign={Math.sign(t.net)}>{formatMoneyChange(t.net)}</td>
              <td className={table.num} data-sign={Math.sign(t.netBps)}>{formatBps(t.netBps)}</td>
              <td>{t.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Report({ report: r }: { report: StrategyReport }) {
  const { overall, equity, checks, skipped } = r
  const tiles = [
    { label: 'Net a trade after charges', value: show(overall.netBps, formatBps), sign: sign(overall.netBps) },
    { label: 't', value: show(overall.t, twoDecimals) },
    { label: 'Hit rate', value: show(overall.hitRate, formatShare) },
    { label: 'Trades', value: formatQty(overall.trades) },
    { label: 'Total return', value: show(equity.totalReturnPct, formatPercent), sign: sign(equity.totalReturnPct) },
    { label: 'Annual return', value: show(equity.annualReturnPct, formatPercent), sign: sign(equity.annualReturnPct) },
    { label: 'Sharpe', value: show(equity.sharpe, twoDecimals) },
    { label: 'Max drawdown', value: show(equity.maxDrawdownPct, formatPercent) },
    { label: 'Deflated Sharpe', value: show(r.deflatedSharpe, formatShare) },
  ]
  return (
    <>
      <section className={styles.panel} aria-label="Verdict">
        <div className={styles.verdict}>
          <p className={styles.verdictLine}>{r.verdict}</p>
          <p>{r.plain}</p>
          <p className={styles.source}>{r.source}</p>
        </div>
        <dl className={styles.tiles} aria-label="Key numbers">
          {tiles.map((t) => (
            <div key={t.label} className={styles.tile}>
              <dt>{t.label}</dt>
              <dd data-sign={t.sign}>{t.value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.caption}>Deflated Sharpe is the chance the Sharpe is real, after allowing for every rule tried.</p>
      </section>
      <Panel title="Equity curve">
        {r.equityCurve.length === 0 ? (
          <p className={table.empty}>No equity curve.</p>
        ) : (
          <Suspense fallback={<div className={styles.chart} />}>
            <CurveChart curve={r.equityCurve} />
          </Suspense>
        )}
      </Panel>
      <Panel title="Periods" caption="Shaped on data to 2024, checked on 2025, and 2026 kept unseen.">
        <StatsTable
          label="Periods"
          rows={[
            ['Shaped (to 2024)', r.periods.shaped],
            ['Checked (2025)', r.periods.checked],
            ['Unseen (2026)', r.periods.unseen],
          ]}
        />
      </Panel>
      <Panel title="Years">
        <YearsTable years={r.years} />
      </Panel>
      <Panel
        title="Checks"
        caption="The same rule entering one session later; the trades split by how much the stock trades; and by market mood, the NIFTY 50's 20-day move: up above +3%, down below -3%, sideways between."
      >
        <StatsTable
          label="Checks"
          rows={[
            ['As tested', overall],
            ['One session late', checks.oneSessionLate],
            ['More traded half', checks.liquidity?.moreTraded],
            ['Less traded half', checks.liquidity?.lessTraded],
            ['Market up', checks.mood?.up],
            ['Market sideways', checks.mood?.sideways],
            ['Market down', checks.mood?.down],
          ]}
        />
      </Panel>
      <Panel
        title="Stress episodes"
        caption="Market falls of 10% or more in the data, peak to low, with the strategy's return on its account during each and the NIFTY 50's move for comparison."
      >
        <StressTable episodes={r.stress} />
      </Panel>
      <Panel title="Skipped signals" caption="Signals the backtest could not take.">
        <dl className={styles.skipped}>
          <div><dt>No free slot</dt><dd>{formatQty(skipped.noSlot)}</dd></div>
          <div><dt>Too large</dt><dd>{formatQty(skipped.tooLarge)}</dd></div>
          <div><dt>Not traded</dt><dd>{formatQty(skipped.notTraded)}</dd></div>
          <div><dt>Too small</dt><dd>{formatQty(skipped.tooSmall)}</dd></div>
        </dl>
      </Panel>
      <Panel title="Recent trades" caption="Newest first.">
        <TradesTable trades={r.recentTrades} />
      </Panel>
    </>
  )
}

export function Strategies() {
  const hintId = useId()
  const ideaHintId = useId()
  const [rule, setRule] = useState<StrategyRule>(EXAMPLE_RULE)
  const [busy, setBusy] = useState<Action>()
  const [answer, setAnswer] = useState<Answer>()
  const [report, setReport] = useState<{ key: string; report: StrategyReport }>()
  const [failure, setFailure] = useState<{ action: Action; message: string }>()
  const [idea, setIdea] = useState('')
  const [refusal, setRefusal] = useState<{ idea: string; reason: string }>()
  const ruleKey = JSON.stringify(rule)
  // Core's sentence or reason answers one exact rule; after an edit it no longer applies.
  const shown = answer?.key === ruleKey ? answer : undefined
  // A report for this exact rule already leads with core's reading; it is not repeated above it.
  const reading = report?.key === ruleKey ? undefined : shown?.plain
  const ready = rule.name.trim() !== '' && rule.entry.trim() !== ''

  const set = (change: Partial<StrategyRule>) => setRule((r) => ({ ...r, ...change }))

  async function run(action: Action) {
    setBusy(action)
    setFailure(undefined)
    if (action === 'backtest') setReport(undefined)
    if (action === 'draft') setRefusal(undefined)
    try {
      if (action === 'draft') {
        const drafted = await draftStrategy({ idea: idea.trim() })
        setRule(drafted.rule)
        setAnswer({ key: JSON.stringify(drafted.rule), plain: drafted.plain })
      } else if (action === 'check') setAnswer({ key: ruleKey, plain: (await checkStrategy({ rule })).plain })
      else setReport({ key: ruleKey, report: await backtestStrategy({ rule }) })
    } catch (error) {
      const failed = describeFailure(error, action === 'draft' ? BRAIN_TEXT : undefined)
      if (!('reason' in failed)) setFailure({ action, message: failed.retry })
      else if (action === 'draft') setRefusal({ idea, reason: failed.reason })
      else setAnswer({ key: ruleKey, reason: failed.reason })
    } finally {
      setBusy(undefined)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !busy) void run('check')
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Strategy Builder</h1>
        <span className={styles.subtitle}>Write a rule and see how it would have traded on NSE, after every Indian charge.</span>
      </header>
      <div className={styles.layout}>
        <div className={styles.side}>
          <section className={styles.idea} aria-label="Idea">
            <label className={forms.field}>
              <span className={forms.label}>Describe your idea</span>
              <textarea
                className={`${forms.input} ${styles.ideaText}`}
                value={idea}
                maxLength={MAX_IDEA}
                rows={3}
                aria-describedby={ideaHintId}
                onChange={(e) => setIdea(e.target.value)}
              />
            </label>
            <p id={ideaHintId} className={styles.hint}>
              The research brain writes it as a rule in the form below. Check the rule and run the backtest yourself.
            </p>
            <div className={styles.actions}>
              <Button variant="secondary" disabled={idea.trim() === '' || busy !== undefined} onClick={() => void run('draft')}>
                {busy === 'draft' ? 'Writing the rule' : 'Write the rule'}
              </Button>
            </div>
            {busy === 'draft' && <p className={styles.hint} role="status">Writing a rule from your idea. This can take up to a minute.</p>}
            {refusal?.idea === idea && <p className={`${styles.plain} ${forms.error}`} role="alert">{refusal.reason}</p>}
          </section>
          <form className={styles.form} aria-label="Rule" onSubmit={submit}>
            <label className={forms.field}>
              <span className={forms.label}>Name</span>
              <input className={forms.input} value={rule.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label className={forms.field}>
              <span className={forms.label}>Entry condition</span>
              <textarea
                className={`${forms.input} ${styles.entry}`}
                value={rule.entry}
                maxLength={500}
                rows={3}
                spellCheck={false}
                aria-describedby={hintId}
                onChange={(e) => set({ entry: e.target.value })}
              />
            </label>
            <p id={hintId} className={styles.hint}>
              Series: <code>open high low close price turnover</code>. Functions: <code>sma(x, n) ema(x, n) highest(x, n) lowest(x, n) std(x, n) ref(x, n) ret(n) rsi(n) atr(n) macd_hist() bb_upper(x, n) bb_lower(x, n) gap() volume_ratio(n)</code>.
              Join them with arithmetic, <code>&gt; &gt;= &lt; &lt;=</code> and <code>and or not</code>; windows are whole numbers, and every function sees only past bars.
              Example: <code>close &gt; sma(close, 200) and rsi(2) &lt; 10</code>
            </p>
            <div className={styles.fields}>
              <div className={`${forms.field} ${styles.wide}`}>
                <span className={forms.label}>Side</span>
                <Segmented
                  label="Side"
                  options={SIDES}
                  value={rule.side ?? 'long'}
                  onChange={(side) => set(side === 'short' ? { side, product: 'intraday' } : { side })}
                />
              </div>
              <div className={`${forms.field} ${styles.wide}`}>
                <span className={forms.label}>Product</span>
                <Segmented
                  label="Product"
                  options={PRODUCTS}
                  value={rule.product ?? 'delivery'}
                  onChange={(product) => set(product === 'delivery' ? { product, side: 'long' } : { product })}
                />
                <span className={styles.hint}>A short rule is intraday: NSE cash shorts close the same day.</span>
              </div>
              <NumberInput label="Universe, top N traded" value={rule.universeTop} onChange={(universeTop) => set({ universeTop })} step={UNIVERSE_STEP} min={1} />
              <NumberInput label="Hold days" value={rule.holdDays} onChange={(holdDays) => set({ holdDays })} step={1} min={1} />
              <NumberInput
                label="Stop %"
                value={toHundredths(rule.stopPct)}
                onChange={(n) => set({ stopPct: fromHundredths(n) })}
                step={PCT_STEP}
                paise
                placeholder="Optional"
              />
              <NumberInput
                label="Target %"
                value={toHundredths(rule.targetPct)}
                onChange={(n) => set({ targetPct: fromHundredths(n) })}
                step={PCT_STEP}
                paise
                placeholder="Optional"
              />
              <NumberInput label="Positions at a time" value={rule.slots} onChange={(slots) => set({ slots })} step={1} min={1} />
              <NumberInput label="Capital (₹)" value={rule.capital} onChange={(capital) => set({ capital })} step={LAKH_PAISE} paise />
              <label className={forms.field}>
                <span className={forms.label}>From</span>
                <input type="date" className={`${forms.input} ${styles.date}`} value={rule.since ?? ''} onChange={(e) => set({ since: e.target.value || undefined })} />
              </label>
              <label className={forms.field}>
                <span className={forms.label}>To</span>
                <input type="date" className={`${forms.input} ${styles.date}`} value={rule.until ?? ''} onChange={(e) => set({ until: e.target.value || undefined })} />
              </label>
            </div>
            <div className={styles.actions}>
              <Button type="submit" variant="secondary" disabled={!ready || busy !== undefined}>
                {busy === 'check' ? 'Checking rule' : 'Check rule'}
              </Button>
              <Button variant="secondary" disabled={!ready || busy !== undefined} onClick={() => void run('backtest')}>
                {busy === 'backtest' ? 'Running backtest' : 'Run backtest'}
              </Button>
            </div>
          </form>
        </div>
        <div className={styles.results}>
          {(reading || shown?.reason) && (
            <section className={styles.panel} aria-label="Rule check">
              {reading && <p className={styles.plain} role="status">{reading}</p>}
              {shown?.reason && <p className={`${styles.plain} ${forms.error}`} role="alert">{shown.reason}</p>}
            </section>
          )}
          {failure ? (
            <div className={styles.panel}>
              <ErrorState message={failure.message} onRetry={() => void run(failure.action)} />
            </div>
          ) : busy === 'backtest' ? (
            <div className={styles.panel}>
              <p className={styles.running} role="status">Testing the rule over its whole period with every Indian charge. This usually takes about 15 s.</p>
              <Skeleton rows={6} />
            </div>
          ) : report ? (
            <Report report={report.report} />
          ) : (
            <p className={`${styles.panel} ${table.empty}`}>Check the rule to read it back in plain English, then run the backtest.</p>
          )}
        </div>
      </div>
    </div>
  )
}
