// UI-SPEC 7.14 Trade review: a person drops a broker's tradebook CSV and polarbear-core, through the
// engine, matches its fills into round trips, stocks, futures and options, prices each at standard Indian
// charges and says plainly what the trades did: a money waterfall from before charges to after them, and on
// Pro what each costly habit cost and the months one by one. The browser reads the file and sends its text;
// nothing is stored.

import { FileUp } from 'lucide-react'
import { useState, type DragEvent, type ReactNode } from 'react'
import { Button, LinkButton } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { Investigation } from '../components/Investigation.tsx'
import { PeriodBars } from '../components/PeriodBars.tsx'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import type { Outcome } from '../components/StationLog.tsx'
import table from '../components/Table.module.css'
import { Tabs } from '../components/Tabs.tsx'
import type { CheckedTrade, TradeMonth, TradeReport, TradeSymbol, TradeWhatIf } from '../data/contract.ts'
import { PlanSheet, sheetFor, type Sheet } from '../billing/Sheets.tsx'
import { useValue } from '../data/live.ts'
import { billing, refreshBilling } from '../data/platform.ts'
import { postStreamed, type Log } from '../data/steps.ts'
import { formatMoney, formatMoneyChange, formatPrice, formatQty, formatShare } from '../format.ts'
import { describeFailure, type Failure } from '../strategies/describe.ts'
import {
  coverage,
  findingChip,
  istStamp,
  MAX_FILE_BYTES,
  MAX_NAME,
  moneySteps,
  monthWords,
  PRODUCT_WORDS,
  SAMPLE_HREF,
  SAMPLE_NAME,
  SEGMENT_WORDS,
  TEMPLATE_HREF,
  TOO_LARGE,
  TRADE_CHECK_TEXT,
  UNREADABLE,
} from './describe.ts'
import { Waterfall } from './Waterfall.tsx'
import styles from './TradeCheck.module.css'

const ROWS = `${table.table} ${screen.table} ${screen.plain}`

function Panel({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <section className={styles.part} aria-label={title}>
      <h2 className={styles.partTitle}>{title}</h2>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  )
}

function SymbolsTable({ symbols }: { symbols: TradeSymbol[] }) {
  return (
    <table className={ROWS} aria-label="P&L by symbol">
      <thead>
        <tr>
          <th scope="col">Symbol</th>
          <th scope="col" data-hide="phone">Segment</th>
          <th scope="col" className={table.num}>Trades</th>
          <th scope="col" className={table.num}>Win rate</th>
          <th scope="col" className={table.num}>Net P&L</th>
        </tr>
      </thead>
      <tbody>
        {symbols.map((s) => (
          <tr key={`${s.symbol}|${s.segment}`}>
            <td className={styles.symbol}>{s.symbol}</td>
            <td data-hide="phone">{SEGMENT_WORDS[s.segment] ?? s.segment}</td>
            <td className={table.num}>{formatQty(s.trades)}</td>
            <td className={table.num}>{formatShare(s.winRate)}</td>
            <td className={table.num} data-sign={Math.sign(s.netPnl)}>{formatMoneyChange(s.netPnl)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TradesTable({ trades }: { trades: CheckedTrade[] }) {
  return (
    <table className={`${ROWS} ${screen.two}`} aria-label="Trades">
      <thead>
        <tr>
          <th scope="col">Trade</th>
          <th scope="col" data-hide="small">Entry</th>
          <th scope="col" data-hide="small">Exit</th>
          <th scope="col" className={table.num} data-hide="narrow">Gross</th>
          <th scope="col" className={table.num}>Net</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t, i) => (
          <tr key={`${t.symbol}|${t.entryAt}|${i}`}>
            <td>
              <span className={styles.symbol}>{t.symbol}</span>
              <small>{t.side === 'long' ? 'Long' : 'Short'} {formatQty(t.qty)}, {(PRODUCT_WORDS[t.product] ?? t.product).toLowerCase()}</small>
            </td>
            <td data-hide="small">{formatPrice(t.entryPrice)}<small>{istStamp(t.entryAt)}</small></td>
            <td data-hide="small">{formatPrice(t.exitPrice)}<small>{istStamp(t.exitAt)}{t.expired && ' expired'}</small></td>
            <td className={table.num} data-hide="narrow" data-sign={Math.sign(t.grossPnl)}>{formatMoneyChange(t.grossPnl)}</td>
            <td className={table.num}>
              <span data-sign={Math.sign(t.netPnl)}>{formatMoneyChange(t.netPnl)}</span>
              <small>{formatMoney(t.charges)} charges</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Pro's habit replay: each costly habit, what its trades made and what the period made without them. */
function Habits({ whatIf }: { whatIf: TradeWhatIf[] }) {
  return (
    <Panel title="Costly habits" caption="What each habit's trades made after charges, and your result if you had skipped them. A trade can show in more than one habit.">
      {whatIf.length === 0 ? (
        <p className={table.empty}>No costly habit stood out in these trades.</p>
      ) : (
        <ul className={styles.habits}>
          {whatIf.map((h) => (
            <li key={h.id} className={styles.habit}>
              <h3 className={styles.habitName}>{h.label}</h3>
              <p className={styles.habitCost} data-sign={Math.sign(h.netPnl)}>{formatMoneyChange(h.netPnl)}</p>
              <p className={styles.caption}>across {formatQty(h.trades)} {h.trades === 1 ? 'trade' : 'trades'}, after charges</p>
              <p className={styles.without}>
                Without them <span data-sign={Math.sign(h.netPnlWithout)}>{formatMoneyChange(h.netPnlWithout)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/** Pro's month by month: what each month's closed trades made after charges, oldest first. */
function Months({ months }: { months: TradeMonth[] }) {
  const periods = months.map((m) => ({
    id: m.month,
    name: monthWords(m.month),
    value: m.netPnl,
    text: formatMoneyChange(m.netPnl),
    detail: `${formatQty(m.trades)} ${m.trades === 1 ? 'trade' : 'trades'}, ${formatShare(m.winRate, 0)} won, ${formatMoney(m.charges)} charges`,
  }))
  return (
    <Panel title="Month by month" caption="What the trades that closed in each month made after charges.">
      <div className={styles.months}>
        <PeriodBars label="Months" periods={periods} />
      </div>
    </Panel>
  )
}

/** Without Pro, the engine counts the habits it held back and keeps one total (D-68); this says what Pro holds. */
function HabitsLock({ report: r }: { report: TradeReport & { locked: { findings: number } } }) {
  const more = r.locked.findings
  return (
    <ProLock
      className={styles.lock}
      what={more > 0 ? `${formatQty(more)} more costly ${more === 1 ? 'habit' : 'habits'} found in these trades` : 'What each costly habit cost you'}
      detail={r.whatIfNetPnl === null ? undefined : `Together, your costly habits' trades made ${formatMoneyChange(r.whatIfNetPnl)} after charges.`}
      holds={['Each costly habit with its rupees', 'Your result if you had skipped them', 'Your trades month by month']}
    />
  )
}

type Tab = 'summary' | 'habits' | 'symbols' | 'trades' | 'skipped' | 'steps'

/** The report a part at a time; its totals stand in the page's head. */
function Report({ report: r, log }: { report: TradeReport; log?: Log }) {
  const [tab, setTab] = useState<Tab>('summary')
  const habits = r.locked ? r.locked.findings : r.whatIf.length
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'summary', label: 'Summary' },
    { value: 'habits', label: 'Habits', count: habits || undefined },
    { value: 'symbols', label: 'Symbols', count: r.bySymbol.length },
    { value: 'trades', label: 'Trades', count: r.roundTrips },
    ...(r.skipped.length > 0 ? [{ value: 'skipped' as const, label: 'Skipped rows', count: r.skipped.length }] : []),
    { value: 'steps', label: 'How it was checked' },
  ]
  const shown = r.trades.length < r.roundTrips ? `The newest ${formatQty(r.trades.length)} of ${formatQty(r.roundTrips)}.` : 'Newest first.'
  return (
    <section className={`${screen.panel} ${styles.reveal}`} aria-label="Report">
      <div className={screen.panelHead}><Tabs label="Report" tabs={tabs} value={tab} onChange={setTab} /></div>
      <div key={tab} className={`${screen.body} ${styles.body}`} tabIndex={0}>
        {tab === 'summary' && (
          <>
            <div className={styles.money}><Waterfall steps={moneySteps(r)} /></div>
            <Panel title="Findings">
              {r.findings.length === 0 ? (
                <p className={table.empty}>Nothing stood out in these trades.</p>
              ) : (
                <ul className={styles.findings}>
                  {r.findings.map((f) => {
                    const chip = findingChip(f.tone)
                    return (
                      <li key={f.id}>
                        <Chip tone={chip.tone}>{chip.label}</Chip>
                        <span>{f.text}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Panel>
          </>
        )}
        {tab === 'habits' && (r.locked ? (
          <HabitsLock report={{ ...r, locked: r.locked }} />
        ) : (
          <>
            <Habits whatIf={r.whatIf} />
            {r.byMonth.length > 0 && <Months months={r.byMonth} />}
          </>
        ))}
        {tab === 'symbols' && <SymbolsTable symbols={r.bySymbol} />}
        {tab === 'trades' && (
          <>
            <p className={styles.caption}>Each buy matched with its sell, first in first out. {shown}</p>
            <TradesTable trades={r.trades} />
          </>
        )}
        {tab === 'skipped' && (
          <table className={ROWS} aria-label="Skipped rows">
            <thead><tr><th scope="col" className={table.num}>Row</th><th scope="col">Why it was not used</th></tr></thead>
            <tbody>
              {r.skipped.map((row) => (
                <tr key={row.row}>
                  <td className={`${table.num} ${styles.row}`}>{row.row}</td>
                  <td className={styles.reasonCell}>{row.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tab === 'steps' && <div className={styles.money}><Investigation log={log} outcome="found" waiting={READING} /></div>}
      </div>
    </section>
  )
}

/** The totals the report opens with, in the page's head. */
function Totals({ report: r }: { report: TradeReport }) {
  const s = r.summary
  return (
    <>
      <Figure label="Charges" note={s.chargesShareOfGross === null ? 'estimated' : `${formatShare(s.chargesShareOfGross)} of gross profit`}>{formatMoney(s.charges)}</Figure>
      <Figure label="Win rate" note={`${s.tradesPerDay.toFixed(1)} trades a day`}>{formatShare(s.winRate)}</Figure>
      <Figure label="Average win" note={`${formatQty(r.roundTrips)} round trips`}>{formatMoney(s.avgWin)}</Figure>
      <Figure label="Average loss" note="a losing trade">{formatMoney(s.avgLoss)}</Figure>
    </>
  )
}

const READING = 'Matching your trades and pricing every charge.'

export function TradeCheck() {
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [report, setReport] = useState<TradeReport>()
  const [failure, setFailure] = useState<Failure>()
  const [live, setLive] = useState<{ log?: Log; outcome?: Outcome }>()
  const [sheet, setSheet] = useState<Sheet>()
  const wallet = useValue(billing)

  async function check(picked: File) {
    if (busy) return
    setFile(picked)
    setReport(undefined)
    setFailure(undefined)
    setLive(undefined)
    if (picked.size > MAX_FILE_BYTES) return setFailure({ reason: TOO_LARGE })
    setBusy(true)
    let log: Log | undefined
    setLive({})
    try {
      const text = await picked.text().catch(() => undefined)
      if (text === undefined) return setFailure({ reason: UNREADABLE })
      setReport(
        await postStreamed<TradeReport>('/v0/trades/analyse', { name: picked.name.slice(0, MAX_NAME), text }, (next) => {
          log = next
          setLive({ log: next })
        }),
      )
      setLive({ log, outcome: 'found' })
    } catch (error) {
      const plan = sheetFor(error)
      if (plan) {
        // The sheet says it calmly (8b), so no failed log or reason shows behind it.
        setSheet(plan)
        setLive(undefined)
        return
      }
      const failed = describeFailure(error, TRADE_CHECK_TEXT)
      setLive({ log, outcome: 'reason' in failed ? 'unsure' : 'error' })
      setFailure(failed)
    } finally {
      setBusy(false)
      void refreshBilling()
    }
  }

  // UI-SPEC D-51: a first report within a minute for someone without a file to hand.
  async function trySample() {
    const res = await fetch(SAMPLE_HREF).catch(() => undefined)
    if (!res?.ok) return setFailure({ retry: 'Could not load the sample tradebook.' })
    void check(new File([await res.text()], SAMPLE_NAME, { type: 'text/csv' }))
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    const dropped = event.dataTransfer.files[0]
    if (dropped) void check(dropped)
  }

  const done = !busy && !failure && report && file ? { report, file } : undefined
  return (
    <div className={screen.screen}>
      <Hero
        label="Trade review"
        title="Trade review"
        figure={
          done && (
            <HeroFigure value={formatMoneyChange(done.report.summary.netPnl)} sign={Math.sign(done.report.summary.netPnl)} words="what these trades made after charges" />
          )
        }
        figures={done && <Totals report={done.report} />}
        lede="Drop your broker's tradebook and see what your trades really made after charges, and what your habits cost you."
      />
      <div className={screen.columns} data-input="">
        <section className={`${screen.panel} ${screen.scroll} ${styles.upload}`} aria-label="Tradebook">
          <label
            className={styles.drop}
            data-dragging={dragging || undefined}
            data-busy={busy || undefined}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
            onDrop={drop}
          >
            <FileUp size={24} strokeWidth={1.5} aria-hidden="true" />
            <span className={styles.dropLead}>Drop your tradebook CSV here, or choose a file</span>
            <span className={styles.caption}>
              Up to 2 MB{wallet?.costs.firstTradeCheckFree && ' · your first check is free'}
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className={styles.file}
              disabled={busy}
              onChange={(e) => {
                const picked = e.target.files?.[0]
                // Cleared so choosing the same file again, after fixing it, checks it again.
                e.target.value = ''
                if (picked) void check(picked)
              }}
            />
          </label>
          <Button variant="secondary" disabled={busy} onClick={() => void trySample()}>Try a sample tradebook</Button>
          {done && (
            <section aria-label="Your file" className={styles.about}>
              <h2 className={styles.partTitle}>{done.file.name} {done.report.broker !== null && <Chip tone="muted">{done.report.broker}</Chip>}</h2>
              <p>{coverage(done.report)}</p>
              <p className={styles.caption}>Charges are estimates at standard Indian charges, not your broker's contract notes.</p>
            </section>
          )}
          <div className={styles.about}>
            <p>Your file is read in memory and not stored.</p>
            <p className={styles.caption}>
              CSV tradebooks from Zerodha, Upstox, Angel One, Dhan and Groww work as exported, stocks, futures and options. Other
              exports work when their columns are named, such as symbol, side, quantity, price and time.
            </p>
          </div>
        </section>
        {done ? <Report report={done.report} log={live?.log} /> : (
          <section className={`${screen.panel} ${screen.scroll} ${styles.waiting}`} aria-label={busy ? 'Checking' : failure ? 'Not checked' : 'Your report'} tabIndex={0}>
            {live && <Investigation log={live.log} outcome={busy ? undefined : live.outcome} waiting={READING} />}
            {busy ? null : failure && 'reason' in failure ? (
              <>
                <div className={styles.refused} role="alert">
                  <p className={styles.refusedLead}>The file could not be checked</p>
                  <p>{failure.reason}</p>
                </div>
                <div className={styles.template}>
                  <LinkButton variant="secondary" size={28} href={TEMPLATE_HREF} download="trade-check-template.csv">
                    Download a CSV template
                  </LinkButton>
                  <span className={styles.caption}>It has the columns the check needs: symbol, side, quantity, price and time.</span>
                </div>
              </>
            ) : failure ? (
              <ErrorState message={failure.retry} onRetry={() => void (file ? check(file) : trySample())} />
            ) : (
              <div className={styles.none}>
                <h2>Your report shows here</h2>
                <ul>
                  <li>Where the money went, from before charges to after them.</li>
                  <li>Each costly habit, in rupees, and your result without it.</li>
                  <li>Your profit or loss by stock, by month and trade by trade.</li>
                </ul>
                <p className={styles.caption}>Nothing is kept after you leave the page.</p>
              </div>
            )}
          </section>
        )}
      </div>
      <PlanSheet sheet={sheet} onClose={() => setSheet(undefined)} />
    </div>
  )
}
