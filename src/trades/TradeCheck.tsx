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
import { Hero, HeroFigure } from '../components/Hero.tsx'
import { Investigation } from '../components/Investigation.tsx'
import { PeriodBars } from '../components/PeriodBars.tsx'
import { ProLock } from '../components/ProLock.tsx'
import type { Outcome } from '../components/StationLog.tsx'
import table from '../components/Table.module.css'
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

function Panel({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <section className={styles.panel} aria-label={title}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  )
}

function SymbolsTable({ symbols }: { symbols: TradeSymbol[] }) {
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="P&L by symbol">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Segment</th>
            <th className={table.num}>Trades</th>
            <th className={table.num}>Win rate</th>
            <th className={table.num}>Net P&L</th>
          </tr>
        </thead>
        <tbody>
          {symbols.map((s) => (
            <tr key={`${s.symbol}|${s.segment}`}>
              <td className={styles.symbol}>{s.symbol}</td>
              <td>{SEGMENT_WORDS[s.segment] ?? s.segment}</td>
              <td className={table.num}>{formatQty(s.trades)}</td>
              <td className={table.num}>{formatShare(s.winRate)}</td>
              <td className={table.num} data-sign={Math.sign(s.netPnl)}>{formatMoneyChange(s.netPnl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TradesTable({ trades }: { trades: CheckedTrade[] }) {
  return (
    <div className={`${table.wrap} ${styles.trades}`}>
      <table className={table.table} aria-label="Trades">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>Product</th>
            <th>Side</th>
            <th className={table.num}>Qty</th>
            <th>Entry time</th>
            <th>Exit time</th>
            <th className={table.num}>Entry</th>
            <th className={table.num}>Exit</th>
            <th className={table.num}>Gross</th>
            <th className={table.num}>Charges</th>
            <th className={table.num}>Net</th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <tr key={`${t.symbol}|${t.entryAt}|${i}`}>
              <td className={styles.symbol}>{t.symbol}</td>
              <td>{PRODUCT_WORDS[t.product] ?? t.product}</td>
              <td className={t.side === 'long' ? table.buy : table.sell}>{t.side === 'long' ? 'Long' : 'Short'}</td>
              <td className={table.num}>{formatQty(t.qty)}</td>
              <td>{istStamp(t.entryAt)}</td>
              <td>
                {istStamp(t.exitAt)}
                {t.expired && <span className={styles.expired}> expired</span>}
              </td>
              <td className={table.num}>{formatPrice(t.entryPrice)}</td>
              <td className={table.num}>{formatPrice(t.exitPrice)}</td>
              <td className={table.num} data-sign={Math.sign(t.grossPnl)}>{formatMoneyChange(t.grossPnl)}</td>
              <td className={table.num}>{formatMoney(t.charges)}</td>
              <td className={table.num} data-sign={Math.sign(t.netPnl)}>{formatMoneyChange(t.netPnl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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

function Report({ name, report: r }: { name: string; report: TradeReport }) {
  const s = r.summary
  const tiles = [
    { label: 'Net P&L', value: formatMoneyChange(s.netPnl), sign: Math.sign(s.netPnl) },
    {
      label: 'Charges',
      value: formatMoney(s.charges),
      note: s.chargesShareOfGross === null ? undefined : `${formatShare(s.chargesShareOfGross)} of the profit before charges`,
    },
    { label: 'Win rate', value: formatShare(s.winRate) },
    { label: 'Average win', value: formatMoney(s.avgWin) },
    { label: 'Average loss', value: formatMoney(s.avgLoss) },
    { label: 'Trades a day', value: s.tradesPerDay.toFixed(1) },
  ]
  const shown = r.trades.length < r.roundTrips ? `The newest ${formatQty(r.trades.length)} of ${formatQty(r.roundTrips)}.` : 'Newest first.'
  return (
    <>
      <section className={styles.panel} aria-label="Report">
        <div className={styles.reportHead}>
          <h2 className={styles.fileName}>{name}</h2>
          {r.broker !== null && <Chip tone="muted">{r.broker}</Chip>}
        </div>
        <p className={styles.coverage}>{coverage(r)}</p>
        <div className={styles.money}>
          <Waterfall steps={moneySteps(r)} />
        </div>
        <dl className={styles.tiles} aria-label="Key numbers">
          {tiles.map((t) => (
            <div key={t.label} className={styles.tile}>
              <dt>{t.label}</dt>
              <dd data-sign={t.sign}>{t.value}</dd>
              {t.note && <dd className={styles.tileNote}>{t.note}</dd>}
            </div>
          ))}
        </dl>
        <p className={styles.note}>Charges are estimates at standard Indian charges, not your broker's contract notes.</p>
      </section>
      {r.locked ? (
        <HabitsLock report={{ ...r, locked: r.locked }} />
      ) : (
        <>
          <Habits whatIf={r.whatIf} />
          {r.byMonth.length > 0 && <Months months={r.byMonth} />}
        </>
      )}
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
      <Panel title="P&L by symbol" caption="After charges, the largest P&L first.">
        <SymbolsTable symbols={r.bySymbol} />
      </Panel>
      <Panel title="Trades" caption={`Each buy matched with its sell, first in first out. ${shown}`}>
        <TradesTable trades={r.trades} />
      </Panel>
      {r.skipped.length > 0 && (
        <Panel title="Skipped rows" caption="Rows the check could not use, by their line in the file.">
          <div className={table.wrap}>
            <table className={table.table} aria-label="Skipped rows">
              <thead>
                <tr>
                  <th className={table.num}>Row</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {r.skipped.map((row) => (
                  <tr key={row.row}>
                    <td className={`${table.num} ${styles.row}`}>{row.row}</td>
                    <td>{row.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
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

  return (
    <div className={styles.page}>
      <Hero
        label="Trade review"
        title="Trade review"
        figure={
          report &&
          file && (
            <HeroFigure
              value={formatMoneyChange(report.summary.netPnl)}
              sign={Math.sign(report.summary.netPnl)}
              words={`what the trades in ${file.name} made after ${formatMoney(report.summary.charges)} of charges.`}
            />
          )
        }
        lede="Drop your broker's tradebook and see what your trades really made after charges, and what your habits cost you."
      >
        <section className={styles.upload} aria-label="Tradebook">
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
          <div className={styles.about}>
            <p>Your file is read in memory and not stored.</p>
            <div>
              <Button variant="secondary" size={28} disabled={busy} onClick={() => void trySample()}>Try a sample tradebook</Button>
            </div>
            <p className={styles.muted}>
              CSV tradebooks from Zerodha, Upstox, Angel One, Dhan and Groww work as exported, stocks, futures and options. Other
              exports work when their columns are named, such as symbol, side, quantity, price and time.
            </p>
          </div>
        </section>
      </Hero>
      <div className={styles.work}>
        {live && (
          <div className={styles.panel}>
            <Investigation log={live.log} outcome={busy ? undefined : live.outcome} waiting={READING} />
          </div>
        )}
        {busy ? null : failure && 'reason' in failure ? (
          <section className={styles.panel} aria-label="Not checked">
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
          </section>
        ) : failure ? (
          <div className={styles.panel}>
            <ErrorState message={failure.retry} onRetry={() => void (file ? check(file) : trySample())} />
          </div>
        ) : report && file ? (
          <div className={styles.reveal}>
            <Report name={file.name} report={report} />
          </div>
        ) : (
          <p className={`${styles.panel} ${table.empty}`}>Your report shows here. Nothing is kept after you leave the page.</p>
        )}
      </div>
      <PlanSheet sheet={sheet} onClose={() => setSheet(undefined)} />
    </div>
  )
}
