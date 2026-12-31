// UI-SPEC 7.11 Strategy Builder: a person writes a trading rule in plain words and core's research brain
// drafts it, or they write it in the rule language or open a setup from core's playbook. polarbear-core reads
// it back as a rule card in plain English and backtests it on NSE data with every Indian charge: the equity
// curve year by year and a plain verdict. Ranges and limits are core's to check; its reason shows by the rule.

import { lazy, Suspense, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import { PlanSheet, sheetFor, type Sheet } from '../billing/Sheets.tsx'
import { BrainLine, DeepThinking, PausedPanel } from '../components/AiControls.tsx'
import { Hero } from '../components/Hero.tsx'
import { Investigation } from '../components/Investigation.tsx'
import { PeriodBars } from '../components/PeriodBars.tsx'
import type { Outcome } from '../components/StationLog.tsx'
import { reducedMotion } from '../components/motion.ts'
import { useBrain } from '../data/brain.ts'
import type { StrategyCheck, StrategyReport, StrategyRule, StrategySetup, StrategyTrade, StrategyYear, StressEpisode, TradeStats } from '../data/contract.ts'
import { useValue } from '../data/live.ts'
import { billing, refreshBilling } from '../data/platform.ts'
import { Paused, postStreamed, type Log } from '../data/steps.ts'
import { checkStrategy, fetchStrategyLibrary } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { formatBps, formatMoney, formatMoneyChange, formatMoneyCompact, formatPercent, formatPrice, formatQty, formatRupees, formatSession, formatShare, MISSING } from '../format.ts'
import forms from '../trading/forms.module.css'
import { BRAIN_TEXT, describeFailure, EXAMPLE_RULE, fromHundredths, plainVerdict, playbookFailure, playbookOrder, setupStatus, START_HERE, toHundredths } from './describe.ts'
import styles from './Strategies.module.css'

const CurveChart = lazy(() => import('./CurveChart.tsx'))

const SIDES = [{ value: 'long', label: 'Long' }, { value: 'short', label: 'Short' }] as const
const PRODUCTS = [{ value: 'delivery', label: 'Delivery' }, { value: 'intraday', label: 'Intraday' }] as const
const UNIVERSE_STEP = 50
const PCT_STEP = 50
const LAKH_PAISE = 100_000 * 100
const MAX_IDEA = 1000
const VIEWS = [{ value: 'builder', label: 'Builder' }, { value: 'playbook', label: 'Playbook' }] as const

type View = (typeof VIEWS)[number]['value']
type Action = 'draft' | 'check' | 'backtest'
/** The live log of the streamed draft or backtest (UI-SPEC 8a), with a pause for credits on a draft. */
type Live = { action: 'draft' | 'backtest'; log?: Log; outcome?: Outcome; resume?: string }

const DRAFT_WAIT = 'Writing a rule from your idea. This can take up to a minute.'
const BACKTEST_WAIT = 'Testing the rule over its whole period with every Indian charge. This usually takes about 15 s.'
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

/** A year's money in whole rupees, in lakh from one lakh: `-₹46,533`, `+₹1.77 L`. */
function yearMoney(paise: number): string {
  const rounded = Math.round(paise / 100) * 100
  const size = Math.abs(rounded)
  return `${rounded < 0 ? '-' : rounded > 0 ? '+' : ''}${size >= LAKH_PAISE ? formatMoneyCompact(size) : formatRupees(size)}`
}

/** Each year's money after every charge, so the curve above it reads year by year. */
function Years({ years }: { years: StrategyYear[] }) {
  const periods = years.map((y) => ({
    id: String(y.year),
    name: String(y.year),
    value: y.net,
    text: yearMoney(y.net),
    detail: `${formatQty(y.trades)} ${y.trades === 1 ? 'trade' : 'trades'}, ${show(y.netBps, formatBps)} a trade`,
  }))
  return (
    <div className={styles.years}>
      <PeriodBars label="Years" periods={periods} />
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
  const word = plainVerdict(r)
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
          {word && <p className={styles.word} data-tone={word.tone}>{word.word}</p>}
          <p className={styles.verdictLine}>{r.verdict}</p>
          <p>{r.plain}</p>
          <p className={styles.source}>{r.source}</p>
        </div>
        <div className={styles.curve}>
          <h3 className={styles.curveTitle}>The account, year by year, after every charge</h3>
          {r.equityCurve.length === 0 ? (
            <p className={table.empty}>No equity curve.</p>
          ) : (
            <Suspense fallback={<div className={styles.chart} />}>
              <CurveChart curve={r.equityCurve} />
            </Suspense>
          )}
          <Years years={r.years} />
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

function Playbook({ busy, onOpen }: { busy: boolean; onOpen: (setup: StrategySetup) => void }) {
  const library = useRequest('strategy-library', fetchStrategyLibrary)
  if (library.failed) {
    return (
      <div className={styles.panel}>
        <ErrorState message={playbookFailure(library.error)} onRetry={library.retry} />
      </div>
    )
  }
  if (!library.data) {
    return (
      <div className={styles.panel}>
        <Skeleton rows={8} />
      </div>
    )
  }
  const { fdr, tried, discovered, survivors, setups } = library.data
  return (
    <section className={styles.panel} aria-label="Playbook">
      <p className={styles.playbookLine}>
        Every setup was tested on NSE from 2016 to 2026 with every Indian charge. It survives only if it passes a false discovery
        test at {formatShare(fdr, 0)} on 2016 to 2024 and makes money in 2025 and in 2026, a year it never saw.
      </p>
      <dl className={styles.tiles} aria-label="Counts">
        <div className={styles.tile}><dt>Tried</dt><dd>{formatQty(tried)}</dd></div>
        <div className={styles.tile}><dt>Found</dt><dd>{formatQty(discovered)}</dd></div>
        <div className={styles.tile}><dt>Survive</dt><dd>{formatQty(survivors)}</dd></div>
      </dl>
      <p className={styles.caption}>Net is the average result of a trade after every charge. Max fall is the account's largest drop from a peak, 2016 to 2026.</p>
      <div className={table.wrap}>
        <table className={table.table} aria-label="Setups">
          <thead>
            <tr>
              <th>Setup</th>
              <th className={table.num}>Net to 2024</th>
              <th className={table.num}>t to 2024</th>
              <th className={table.num}>Net 2025</th>
              <th className={table.num}>Net 2026</th>
              <th className={table.num}>Max fall</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {playbookOrder(setups).map((s) => {
              const { shaped, checked, unseen } = s.periods
              const status = setupStatus(s)
              return (
                <tr key={JSON.stringify(s.rule)}>
                  <td>
                    <div className={styles.setup}>
                      <span className={styles.setupName}>{s.rule.name}</span>
                      <span className={styles.caption}>{s.plain}</span>
                    </div>
                  </td>
                  <td className={table.num} data-sign={sign(shaped.netBps)}>{show(shaped.netBps, formatBps)}</td>
                  <td className={table.num}>{show(shaped.t, twoDecimals)}</td>
                  <td className={table.num} data-sign={sign(checked.netBps)}>{show(checked.netBps, formatBps)}</td>
                  <td className={table.num} data-sign={sign(unseen.netBps)}>{show(unseen.netBps, formatBps)}</td>
                  <td className={table.num}>{show(s.maxDrawdownPct, formatPercent)}</td>
                  <td><Chip tone={status.tone}>{status.label}</Chip></td>
                  <td>
                    <Button variant="secondary" size={28} disabled={busy} onClick={() => onOpen(s)}>Open in builder</Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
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
  const [view, setView] = useState<View>('builder')
  const [live, setLive] = useState<Live>()
  const [sheet, setSheet] = useState<Sheet>()
  const [deep, setDeep] = useState(false)
  const wallet = useValue(billing)
  const brain = useBrain()
  const canThink = wallet?.features.includes('deepThinking') ?? false
  const top = useRef<HTMLDivElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const ideaBox = useRef<HTMLTextAreaElement>(null)
  const ruleKey = JSON.stringify(rule)
  // Core's sentence or reason answers one exact rule; after an edit it no longer applies.
  const shown = answer?.key === ruleKey ? answer : undefined
  // A report for this exact rule already leads with core's reading; it is not repeated above it.
  const reading = report?.key === ruleKey ? undefined : shown?.plain
  const ready = rule.name.trim() !== '' && rule.entry.trim() !== ''

  const set = (change: Partial<StrategyRule>) => setRule((r) => ({ ...r, ...change }))

  function fill(next: StrategyRule, plain: string) {
    setRule(next)
    setAnswer({ key: JSON.stringify(next), plain })
  }

  function open(setup: StrategySetup) {
    fill(setup.rule, setup.plain)
    setView('builder')
    // The button may sit far down a long table; the form it filled starts at the top of the page.
    top.current?.scrollIntoView()
  }

  async function run(action: Action, resume?: { id: string; log?: Log }) {
    const before = live
    setBusy(action)
    setFailure(undefined)
    if (action === 'backtest') {
      setReport(undefined)
      // The button ends a long form; the live log opens at the top of the results, often off screen.
      results.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
    if (action === 'draft') setRefusal(undefined)
    let log = resume?.log
    const streamed = action === 'check' ? undefined : action
    const onLog = (next: Log) => {
      log = next
      if (streamed) setLive({ action: streamed, log: next })
    }
    if (streamed) setLive({ action: streamed, log })
    try {
      if (action === 'draft') {
        const drafted = resume
          ? await postStreamed<StrategyCheck>('/v0/strategies/draft/resume', { resume: resume.id }, onLog, resume.log)
          : await postStreamed<StrategyCheck>('/v0/strategies/draft', { idea: idea.trim(), thinking: deep }, onLog)
        fill(drafted.rule, drafted.plain)
      } else if (action === 'check') setAnswer({ key: ruleKey, plain: (await checkStrategy({ rule })).plain })
      else setReport({ key: ruleKey, report: await postStreamed<StrategyReport>('/v0/strategies/backtest', { rule }, onLog) })
      if (streamed) setLive({ action: streamed, log, outcome: 'found' })
    } catch (error) {
      if (error instanceof Paused && streamed) {
        setLive({ action: streamed, log, outcome: 'paused', resume: error.resume })
        return
      }
      const plan = sheetFor(error)
      if (plan) {
        // The sheet says it calmly (8b); a refused resume stays paused so it can go on after a top-up.
        setSheet(plan)
        setLive(resume ? before : undefined)
        return
      }
      const failed = describeFailure(error, action === 'draft' ? BRAIN_TEXT : undefined)
      // A refused idea or rule shows as unsure; anything else is a failure, said plainly.
      if (streamed) setLive({ action: streamed, log, outcome: 'reason' in failed ? 'unsure' : 'error' })
      if (!('reason' in failed)) setFailure({ action, message: failed.retry })
      else if (action === 'draft') setRefusal({ idea, reason: failed.reason })
      else setAnswer({ key: ruleKey, reason: failed.reason })
    } finally {
      setBusy(undefined)
      if (streamed) void refreshBilling()
      if (action === 'draft') brain.refresh()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ready && !busy) void run('check')
  }

  function editIdea(text: string) {
    setIdea(text)
    brain.nudge()
  }

  // A draft's or backtest's board sits at the top of the results, beside the rule it is working on.
  const board = live && (
    <div className={styles.panel}>
      <Investigation log={live.log} outcome={live.outcome} waiting={live.action === 'draft' ? DRAFT_WAIT : BACKTEST_WAIT} />
    </div>
  )

  return (
    <div className={styles.page} ref={top}>
      <Hero
        label="Strategy Builder"
        kicker={<BrainLine status={brain.status} />}
        title="Strategy Builder"
        lede="Write a trading idea in plain words. PolarBear turns it into a rule you can read, then tests it on ten years of NSE prices after every Indian charge."
      >
        <section className={styles.idea} aria-label="Idea">
          <label className={forms.field}>
            <span className={forms.label}>Describe your idea</span>
            <textarea
              ref={ideaBox}
              className={`${forms.input} ${styles.ideaText}`}
              value={idea}
              maxLength={MAX_IDEA}
              rows={3}
              aria-describedby={ideaHintId}
              onChange={(e) => editIdea(e.target.value)}
            />
          </label>
          <p className={styles.startLabel} aria-hidden="true">Start here</p>
          <div role="group" aria-label="Start here" className={styles.start}>
            {START_HERE.map((example) => (
              <button
                key={example.kind}
                type="button"
                className={styles.example}
                disabled={busy !== undefined}
                onClick={() => {
                  editIdea(example.idea)
                  ideaBox.current?.focus()
                }}
              >
                <span className={styles.exampleKind}>{example.kind}</span>
                <span className={styles.exampleIdea}>{example.idea}</span>
                <span className={styles.exampleWhy}>{example.why}</span>
              </button>
            ))}
          </div>
          <p id={ideaHintId} className={styles.hint}>
            The research brain writes it as a rule in the form below. Check the rule and run the backtest yourself.
          </p>
          <div className={styles.actions}>
            <Button variant="primary" disabled={idea.trim() === '' || busy !== undefined} onClick={() => void run('draft')}>
              {busy === 'draft' ? 'Writing the rule' : 'Write the rule'}
            </Button>
            <DeepThinking
              on={deep}
              allowed={canThink}
              disabled={busy !== undefined}
              onToggle={() => (canThink ? setDeep((d) => !d) : setSheet({ kind: 'pro', feature: 'deepThinking', message: 'Deep thinking is part of Pro.' }))}
            />
          </div>
          {refusal?.idea === idea && (
            <p className={`${styles.refused} ${forms.error}`} role="alert">
              <strong>Refused:</strong> {refusal.reason}
            </p>
          )}
        </section>
      </Hero>
      <div className={styles.work}>
        <div className={styles.views}>
          <Tabs label="Strategy Builder" tabs={VIEWS} value={view} onChange={setView} />
        </div>
        {view === 'playbook' && <Playbook busy={busy !== undefined} onOpen={open} />}
        <div className={styles.builder} hidden={view === 'playbook'}>
          <form className={styles.form} aria-label="Rule" onSubmit={submit}>
            <h2 className={styles.formTitle}>Your rule</h2>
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
          <div className={styles.results} ref={results}>
            {board}
            {live?.action === 'draft' && live.resume && <PausedPanel onResume={() => void run('draft', { id: live.resume!, log: live.log })} />}
            {(reading || shown?.reason) && (
              <section className={styles.card} aria-label="Rule check" data-refused={shown?.reason ? '' : undefined}>
                <p className={styles.cardKicker}>Your rule, as the backtester reads it</p>
                <h2 className={styles.cardName}>{rule.name}</h2>
                <code className={styles.cardEntry}>{rule.entry}</code>
                {reading && <p className={styles.cardPlain} role="status">{reading}</p>}
                {shown?.reason && (
                  <p className={`${styles.cardPlain} ${forms.error}`} role="alert">
                    <strong>Refused:</strong> {shown.reason}
                  </p>
                )}
              </section>
            )}
            {failure ? (
              <div className={styles.panel}>
                <ErrorState message={failure.message} onRetry={() => void run(failure.action)} />
              </div>
            ) : (
              !report && !live && !reading && !shown?.reason && (
                <p className={`${styles.panel} ${table.empty}`}>Check the rule to read it back in plain English, then run the backtest.</p>
              )
            )}
          </div>
          {busy !== 'backtest' && !failure && report && (
            <div className={styles.report}>
              <Report report={report.report} />
            </div>
          )}
        </div>
      </div>
      <PlanSheet sheet={sheet} onClose={() => setSheet(undefined)} />
    </div>
  )
}
