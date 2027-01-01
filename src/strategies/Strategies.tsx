// UI-SPEC 7.11 Strategy Builder: a person writes a trading rule in plain words and core's research brain
// drafts it, or they write it in the rule language or open a setup from core's playbook. polarbear-core reads
// it back as a rule card in plain English and backtests it on NSE data with every Indian charge: the equity
// curve year by year and a plain verdict. Ranges and limits are core's to check; its reason shows by the rule.

import { Search } from 'lucide-react'
import { lazy, Suspense, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import screen from '../components/Screen.module.css'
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

const INPUTS = [{ value: 'idea', label: 'Your idea' }, { value: 'rule', label: 'Your rule' }] as const
const ROWS = `${table.table} ${screen.table}`

type View = (typeof VIEWS)[number]['value']
type Input = (typeof INPUTS)[number]['value']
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
    <section className={styles.part} aria-label={title}>
      <h3 className={styles.partTitle}>{title}</h3>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  )
}

function StatsTable({ label, rows }: { label: string; rows: [string, TradeStats | undefined][] }) {
  return (
    <table className={`${ROWS} ${screen.plain} ${screen.two}`} aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Part</th>
          <th scope="col" className={table.num}>Net a trade</th>
          <th scope="col" className={table.num} data-hide="small">Before costs</th>
          <th scope="col" className={table.num} data-hide="phone">Win rate</th>
          <th scope="col" className={table.num} data-hide="narrow">Average win</th>
          <th scope="col" className={table.num}>Costs paid</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, s]) => (
          <tr key={name}>
            <td>{name}<small>{show(s?.trades, formatQty)} trades</small></td>
            <td className={table.num}><span data-sign={sign(s?.netBps)}>{show(s?.netBps, formatBps)}</span><small>t {show(s?.t, twoDecimals)}</small></td>
            <td className={table.num} data-hide="small">{show(s?.grossBps, formatBps)}<small>{show(s?.costBps, costBps)} costs</small></td>
            <td className={table.num} data-hide="phone">{show(s?.hitRate, formatShare)}</td>
            <td className={table.num} data-hide="narrow">{show(s?.avgWinBps, formatBps)}<small>{show(s?.avgLossBps, formatBps)} loss</small></td>
            <td className={table.num}>{show(s?.costsPaid, formatMoney)}</td>
          </tr>
        ))}
      </tbody>
    </table>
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
  if (episodes.length === 0) return <p className={screen.none}>No market fell 10% or more in the test period.</p>
  return (
    <table className={`${ROWS} ${screen.plain} ${screen.two}`} aria-label="Stress episodes">
      <thead>
        <tr>
          <th scope="col">Market</th>
          <th scope="col" className={table.num}>Its fall</th>
          <th scope="col" className={table.num} data-hide="phone">NIFTY 50</th>
          <th scope="col" className={table.num}>Strategy</th>
          <th scope="col" className={table.num} data-hide="phone">Trades</th>
        </tr>
      </thead>
      <tbody>
        {episodes.map((e) => (
          <tr key={`${e.market}|${e.from}`}>
            <td>{e.market}<small>{formatSession(e.from)} to {formatSession(e.to)}</small></td>
            <td className={table.num}>{formatPercent(e.marketFallPct)}</td>
            <td className={table.num} data-hide="phone">{show(e.niftyPct, formatPercent)}</td>
            <td className={table.num} data-sign={Math.sign(e.strategyReturnPct)}>{formatPercent(e.strategyReturnPct)}</td>
            <td className={table.num} data-hide="phone">{formatQty(e.trades)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TradesTable({ trades }: { trades: StrategyTrade[] }) {
  if (trades.length === 0) return <p className={screen.none}>No trades.</p>
  return (
    <table className={`${ROWS} ${screen.plain} ${screen.two}`} aria-label="Recent trades">
      <thead>
        <tr>
          <th scope="col">Trade</th>
          <th scope="col" data-hide="small">Entry</th>
          <th scope="col" data-hide="small">Exit</th>
          <th scope="col" data-hide="narrow">Exit reason</th>
          <th scope="col" className={table.num}>Net</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t, i) => (
          <tr key={`${t.symbol}|${t.entryDay}|${i}`}>
            <td>{t.symbol}<small>{t.side === 'long' ? 'Long' : 'Short'} {formatQty(t.qty)}</small></td>
            <td data-hide="small">{formatPrice(t.entry)}<small>{formatSession(t.entryDay)}</small></td>
            <td data-hide="small">{formatPrice(t.exit)}<small>{formatSession(t.exitDay)}</small></td>
            <td data-hide="narrow">{t.reason}<small>{formatMoney(t.costs)} costs</small></td>
            <td className={table.num}>
              <span data-sign={Math.sign(t.net)}>{formatMoneyChange(t.net)}</span>
              <small data-sign={Math.sign(t.netBps)}>{formatBps(t.netBps)}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type ReportTab = 'result' | 'checks' | 'stress' | 'trades' | 'steps'

/** Core's verdict stays on top; the curve, the checks behind it and the trades each take the panel in turn. */
function Report({ report: r, log }: { report: StrategyReport; log?: Log }) {
  const [tab, setTab] = useState<ReportTab>('result')
  const { overall, equity, checks, skipped } = r
  const word = plainVerdict(r)
  const tiles = [
    { label: 'Net a trade after charges', value: show(overall.netBps, formatBps), sign: sign(overall.netBps) },
    { label: 'Trades', value: formatQty(overall.trades) },
    { label: 'Win rate', value: show(overall.hitRate, formatShare) },
    { label: 'Total return', value: show(equity.totalReturnPct, formatPercent), sign: sign(equity.totalReturnPct) },
    { label: 'Annual return', value: show(equity.annualReturnPct, formatPercent), sign: sign(equity.annualReturnPct) },
    { label: 'Max drawdown', value: show(equity.maxDrawdownPct, formatPercent) },
    { label: 'Sharpe', value: show(equity.sharpe, twoDecimals) },
    { label: 'Deflated Sharpe', value: show(r.deflatedSharpe, formatShare) },
  ]
  return (
    <section className={`${screen.panel} ${styles.report}`} aria-label="Verdict">
      <div className={styles.verdict}>
        {word && <p className={styles.word} data-tone={word.tone}>{word.word}</p>}
        <p className={styles.verdictLine}>{r.verdict}</p>
        <dl className={styles.tiles} aria-label="Key numbers">
          {tiles.map((t) => <div key={t.label}><dt>{t.label}</dt><dd data-sign={t.sign}>{t.value}</dd></div>)}
        </dl>
      </div>
      <div className={screen.panelHead}>
        <Tabs
          label="Report"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'result', label: 'Year by year' },
            { value: 'checks', label: 'Checks' },
            { value: 'stress', label: 'Market falls', count: r.stress.length },
            { value: 'trades', label: 'Recent trades', count: r.recentTrades.length },
            { value: 'steps', label: 'How it was tested' },
          ]}
        />
      </div>
      <div key={tab} className={`${screen.body} ${styles.reportBody}`} tabIndex={0}>
        {tab === 'result' && (
          <>
            {r.equityCurve.length === 0 ? (
              <p className={screen.none}>No equity curve.</p>
            ) : (
              <Suspense fallback={<div className={styles.chart} />}>
                <CurveChart curve={r.equityCurve} />
              </Suspense>
            )}
            <Years years={r.years} />
          </>
        )}
        {tab === 'checks' && (
          <>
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
              title="Other tests"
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
            <Panel title="Skipped signals" caption="Signals the backtest could not take.">
              <dl className={styles.skipped}>
                <div><dt>No free slot</dt><dd>{formatQty(skipped.noSlot)}</dd></div>
                <div><dt>Too large</dt><dd>{formatQty(skipped.tooLarge)}</dd></div>
                <div><dt>Not traded</dt><dd>{formatQty(skipped.notTraded)}</dd></div>
                <div><dt>Too small</dt><dd>{formatQty(skipped.tooSmall)}</dd></div>
              </dl>
            </Panel>
          </>
        )}
        {tab === 'stress' && (
          <>
            <p className={styles.caption}>Market falls of 10% or more in the data, peak to low, with the strategy's return on its account during each.</p>
            <StressTable episodes={r.stress} />
          </>
        )}
        {tab === 'trades' && <TradesTable trades={r.recentTrades} />}
        {tab === 'steps' && (
          <>
            <p>{r.plain}</p>
            <p className={styles.caption}>{r.source}</p>
            <p className={styles.caption}>Deflated Sharpe is the chance the Sharpe is real, after allowing for every rule tried.</p>
            <Investigation log={log} outcome="found" waiting={BACKTEST_WAIT} />
          </>
        )}
      </div>
    </section>
  )
}

function Playbook({ busy, onOpen }: { busy: boolean; onOpen: (setup: StrategySetup) => void }) {
  const library = useRequest('strategy-library', fetchStrategyLibrary)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [picked, setPicked] = useState<string>()
  if (library.failed) {
    return (
      <div className={screen.panel}>
        <ErrorState message={playbookFailure(library.error)} onRetry={library.retry} />
      </div>
    )
  }
  if (!library.data) return <div className={screen.panel}><Skeleton rows={8} /></div>
  const { fdr, tried, discovered, survivors, setups } = library.data
  const ordered = playbookOrder(setups).map((s) => ({ ...s, key: JSON.stringify(s.rule), status: setupStatus(s) }))
  const words = search.trim().toLowerCase()
  const shown = ordered.filter((s) => (status === '' || s.status.label === status) && (words === '' || `${s.rule.name} ${s.plain}`.toLowerCase().includes(words)))
  const chosen = shown.find((s) => s.key === picked) ?? shown[0]
  return (
    <div className={screen.columns} data-detail="">
      <section className={screen.panel} aria-label="Playbook">
        <dl className={styles.counts} aria-label="Counts">
          <div><dt>Tried</dt><dd>{formatQty(tried)}</dd></div>
          <div><dt>Found</dt><dd>{formatQty(discovered)}</dd></div>
          <div><dt>Survive</dt><dd>{formatQty(survivors)}</dd></div>
        </dl>
        <div className={screen.tools}>
          <label className={screen.search}>
            <Search size={15} strokeWidth={1.5} aria-hidden="true" />
            <input type="search" aria-label="Search the setups" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <select className={screen.select} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Every setup</option>
            {[...new Set(ordered.map((s) => s.status.label))].map((l) => <option key={l}>{l}</option>)}
          </select>
          <span className={screen.count}>{formatQty(shown.length)} shown</span>
        </div>
        <div className={screen.body}>
          {shown.length === 0 ? <p className={screen.none}>No setup matches.</p> : (
            <table className={ROWS} aria-label="Setups">
              <thead>
                <tr>
                  <th scope="col">Setup</th>
                  <th scope="col" className={table.num} data-hide="small">To 2024</th>
                  <th scope="col" className={table.num} data-hide="phone">2025</th>
                  <th scope="col" className={table.num}>2026</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.key} aria-selected={s === chosen} onClick={() => setPicked(s.key)}>
                    <td className={styles.setupName}><button type="button" className={screen.pick}>{s.rule.name}</button></td>
                    <td className={table.num} data-hide="small" data-sign={sign(s.periods.shaped.netBps)}>{show(s.periods.shaped.netBps, formatBps)}</td>
                    <td className={table.num} data-hide="phone" data-sign={sign(s.periods.checked.netBps)}>{show(s.periods.checked.netBps, formatBps)}</td>
                    <td className={table.num} data-sign={sign(s.periods.unseen.netBps)}>{show(s.periods.unseen.netBps, formatBps)}</td>
                    <td><Chip tone={s.status.tone}>{s.status.label}</Chip></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
      <section className={`${screen.panel} ${screen.scroll} ${styles.setup}`} aria-label="Setup" tabIndex={0}>
        {chosen && (
          <>
            <div className={styles.setupHead}>
              <h2 className={styles.cardName}>{chosen.rule.name}</h2>
              <Chip tone={chosen.status.tone}>{chosen.status.label}</Chip>
            </div>
            <p>{chosen.plain}</p>
            <code className={styles.cardEntry}>{chosen.rule.entry}</code>
            <dl className={styles.tiles} aria-label="Setup numbers">
              <div><dt>Net a trade, to 2024</dt><dd data-sign={sign(chosen.periods.shaped.netBps)}>{show(chosen.periods.shaped.netBps, formatBps)}</dd></div>
              <div><dt>t to 2024</dt><dd>{show(chosen.periods.shaped.t, twoDecimals)}</dd></div>
              <div><dt>2025</dt><dd data-sign={sign(chosen.periods.checked.netBps)}>{show(chosen.periods.checked.netBps, formatBps)}</dd></div>
              <div><dt>2026, unseen</dt><dd data-sign={sign(chosen.periods.unseen.netBps)}>{show(chosen.periods.unseen.netBps, formatBps)}</dd></div>
              <div><dt>Max drawdown</dt><dd>{show(chosen.maxDrawdownPct, formatPercent)}</dd></div>
            </dl>
            <div><Button variant="primary" disabled={busy} onClick={() => onOpen(chosen)}>Open in builder</Button></div>
          </>
        )}
        <p className={`${styles.caption} ${styles.terms}`}>
          Every setup was tested on NSE from 2016 to 2026 with every Indian charge. It survives only if it passes a false discovery
          test at {formatShare(fdr, 0)} on 2016 to 2024 and makes money in 2025 and in 2026, a year it never saw.
        </p>
      </section>
    </div>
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
  const [input, setInput] = useState<Input>('idea')
  const [live, setLive] = useState<Live>()
  const [sheet, setSheet] = useState<Sheet>()
  const [deep, setDeep] = useState(false)
  const wallet = useValue(billing)
  const brain = useBrain()
  const canThink = wallet?.features.includes('deepThinking') ?? false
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
    setInput('rule')
  }

  async function run(action: Action, resume?: { id: string; log?: Log }) {
    const before = live
    setBusy(action)
    setFailure(undefined)
    if (action === 'backtest') {
      setReport(undefined)
      // On a phone the results stand under a long form, often off screen.
      if (matchMedia('(max-width: 1023px)').matches) results.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
    if (action === 'draft') {
      setRefusal(undefined)
      setReport(undefined)
    }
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
        setInput('rule')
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

  const reportShown = busy !== 'backtest' && !failure && report && !reading && !shown?.reason
  return (
    <div className={screen.screen}>
      <Hero
        label="Strategy Builder"
        kicker={<BrainLine status={brain.status} />}
        title="Strategy Builder"
        lede="Write a trading idea in plain words. PolarBear turns it into a rule you can read, then tests it on ten years of NSE prices after every Indian charge."
        aside={<Segmented label="Strategy Builder" options={VIEWS} value={view} onChange={setView} />}
      />
      {view === 'playbook' && <Playbook busy={busy !== undefined} onOpen={open} />}
      {/* The builder stays mounted behind the playbook, so an idea and its report are still there on the way back. */}
      <div className={`${screen.columns} ${styles.builder}`} data-input="" hidden={view === 'playbook'}>
        <div className={screen.panel}>
          <div className={screen.panelHead}><Tabs label="What to test" tabs={INPUTS} value={input} onChange={setInput} /></div>
          <section className={`${screen.scroll} ${styles.form}`} aria-label="Idea" hidden={input !== 'idea'}>
            <label className={forms.field}>
              <span className={forms.label}>Describe your idea</span>
              <textarea
                ref={ideaBox}
                className={`${forms.input} ${styles.ideaText}`}
                value={idea}
                maxLength={MAX_IDEA}
                rows={4}
                aria-describedby={ideaHintId}
                onChange={(e) => editIdea(e.target.value)}
              />
            </label>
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
              The research brain writes it as a rule under Your rule. Check the rule and run the backtest yourself.
            </p>
          </section>
          <form className={`${screen.scroll} ${styles.form}`} aria-label="Rule" onSubmit={submit} hidden={input !== 'rule'}>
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
            <div className={`${styles.actions} ${styles.sticky}`}>
              <Button type="submit" variant="secondary" disabled={!ready || busy !== undefined}>
                {busy === 'check' ? 'Checking rule' : 'Check rule'}
              </Button>
              <Button variant="primary" disabled={!ready || busy !== undefined} onClick={() => void run('backtest')}>
                {busy === 'backtest' ? 'Running backtest' : 'Run backtest'}
              </Button>
            </div>
          </form>
        </div>
        <div className={screen.detail} ref={results}>
          {reportShown ? <Report key={report.key} report={report.report} log={live?.action === 'backtest' ? live.log : undefined} /> : (
            <section className={`${screen.panel} ${screen.scroll} ${styles.results}`} aria-label="Results" tabIndex={0}>
              {live && <Investigation log={live.log} outcome={live.outcome} waiting={live.action === 'draft' ? DRAFT_WAIT : BACKTEST_WAIT} />}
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
                <ErrorState message={failure.message} onRetry={() => void run(failure.action)} />
              ) : !live && !reading && !shown?.reason && (
                <div className={styles.none}>
                  <h2>Your result shows here</h2>
                  <ol>
                    <li>Describe an idea, or write the rule yourself.</li>
                    <li>Check the rule to read it back in plain English.</li>
                    <li>Run the backtest for a plain verdict after every charge.</li>
                  </ol>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
      <PlanSheet sheet={sheet} onClose={() => setSheet(undefined)} />
    </div>
  )
}
