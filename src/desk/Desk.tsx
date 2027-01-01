// The call desk, for admins and PB_DESK_EMAILS: pick a NIFTY option and a script (or your own entry) and PolarBear
// works out the call the academy's way, entry, stop and targets at 10, 16.66, 25, 50, 75 and 100% above the entry,
// with rupees per lot after charges, a review before the trade, what the price did after the trigger, spoken alerts
// and a test of every script on recent sessions. It never places an order. Anyone else is sent home.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Hero } from '../components/Hero.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { Skeleton } from '../components/Skeleton.tsx'
import table from '../components/Table.module.css'
import { ApiError } from '../data/api.ts'
import type { DeskBacktest, DeskCall, DeskCallRequest, DeskContracts, DeskOutcome, DeskScriptId } from '../data/contract.ts'
import { deskAnalyse, deskBacktest, deskContracts } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { MISSING, formatMoney, formatTime } from '../format.ts'
import { toast } from '../components/Toast.tsx'
import { alerts, NOTHING_SEEN, seen, speak, type Seen } from './alerts.ts'
import { DeskChart, type DeskLine } from './DeskChart.tsx'
import styles from './Desk.module.css'

const REFRESH_MS = 20_000
const TICK_PAISE = 5
const SESSIONS = 10
const SCRIPTS: { value: DeskScriptId; label: string }[] = [
  { value: 'orb', label: 'Opening range break' },
  { value: 'morning', label: 'Morning high break' },
  { value: 'vwap', label: 'VWAP reclaim' },
  { value: 'manual', label: 'Your own entry' },
]
const HOW: Record<string, string> = { target: 'at the target', stop: 'at the stop', time: 'at 15:15', open: 'still open' }

// A scalper reads minutes, not seconds.
const hhmm = (ms: number) => formatTime(ms).slice(0, 5)
const rupees = (r: number) => formatMoney(Math.round(r * 100))
const signed = (r: number) => (r > 0 ? `+${rupees(r)}` : rupees(r))
const price = (r: number | null | undefined) => (r === null || r === undefined ? MISSING : r.toFixed(2))
const share = (f: number | null | undefined) => (f === null || f === undefined ? MISSING : `${Math.round(f * 100)}%`)
const sign = (n: number) => (n === 0 ? undefined : n > 0 ? 1 : -1)

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.head}>
        <h2 className={styles.heading}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function atTheMoney(data: DeskContracts, kind: 'CE' | 'PE') {
  return data.options.find((o) => o.strike === data.atm && o.kind === kind)
}

function Contracts({ data, token, onPick, onExpiry }: { data: DeskContracts; token?: string; onPick: (token: string) => void; onExpiry: (e: string) => void }) {
  const strikes = [...new Set(data.options.map((o) => o.strike))]
  const atmCall = atTheMoney(data, 'CE')
  const atmPut = atTheMoney(data, 'PE')
  const cell = (strike: number, kind: 'CE' | 'PE') => {
    const o = data.options.find((x) => x.strike === strike && x.kind === kind)
    if (!o) return <td className={table.num}>{MISSING}</td>
    return (
      <td className={table.num}>
        <button type="button" className={styles.pick} aria-pressed={o.token === token} aria-label={`${o.symbol}, last ${price(o.ltp)}`} onClick={() => onPick(o.token)}>
          {price(o.ltp)}
        </button>
      </td>
    )
  }
  return (
    <div className={styles.contracts}>
      <p className={styles.line}>
        NIFTY {data.spot.toFixed(2)} · at the money {data.atm} · lot {data.options[0]?.lot ?? MISSING}
      </p>
      <Segmented label="Expiry" options={data.expiries.map((e) => ({ value: e, label: e }))} value={data.expiry} onChange={onExpiry} />
      <div className={styles.quick}>
        {atmCall && (
          <Button variant={atmCall.token === token ? 'primary' : 'secondary'} onClick={() => onPick(atmCall.token)}>
            At-the-money call {price(atmCall.ltp)}
          </Button>
        )}
        {atmPut && (
          <Button variant={atmPut.token === token ? 'primary' : 'secondary'} onClick={() => onPick(atmPut.token)}>
            At-the-money put {price(atmPut.ltp)}
          </Button>
        )}
      </div>
      <div className={`${table.wrap} ${styles.strikes}`}>
        <table className={table.table}>
          <thead>
            <tr>
              <th className={table.num}>Call</th>
              <th className={table.num}>Strike</th>
              <th className={table.num}>Put</th>
            </tr>
          </thead>
          <tbody>
            {strikes.map((s) => (
              <tr key={s} className={s === data.atm ? styles.atm : undefined}>
                {cell(s, 'CE')}
                <td className={table.num}>{s}</td>
                {cell(s, 'PE')}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** The call's state in one line a trader reads at a glance: where the price is against the entry and what is next. */
function Now({ call }: { call: DeskCall }) {
  const plan = call.plan
  const last = call.ltp ?? call.last?.price ?? null
  if (!plan || !call.levels || last === null) return null
  const o = call.outcome
  const hits = o?.filled ? o.hits.map((h) => h.label) : []
  const next = call.review?.targets.find((t) => !hits.includes(t.label))
  const base = o?.filled ? o.fill : plan.entry
  const move = last / base - 1
  const state = !o?.filled
    ? last >= plan.entry
      ? 'Above the entry: waiting for a fill'
      : `Waiting: entry above ${price(plan.entry)}, ${share(plan.entry / last - 1)} away`
    : o.stoppedAt
      ? `Stopped at ${price(plan.stop)}${hits.length ? ` after ${hits.length} target${hits.length === 1 ? '' : 's'}` : ''}`
      : `In the trade from ${price(o.fill)}: ${hits.length} of ${call.levels.length} targets hit`
  return (
    <div className={styles.now} role="status">
      <div>
        <span className={styles.small}>Last</span>
        <b className={styles.big}>{price(last)}</b>
        <span className={styles.small} data-sign={sign(move)}>
          {move > 0 ? '+' : ''}
          {share(move)} from {o?.filled ? 'the fill' : 'the entry'}
        </span>
      </div>
      <div className={styles.state}>
        <b>{state}</b>
        {next && !(o?.filled && o.stoppedAt) && (
          <span className={styles.small}>
            Next: {next.label} at {price(next.price)}, {share(next.price / last - 1)} away
            {next.indexPoints !== null ? `, NIFTY ${next.indexPoints > 0 ? '+' : ''}${next.indexPoints} pts` : ''} · {signed(next.money.net)} a lot
          </span>
        )}
      </div>
      <Button variant="secondary" onClick={() => void copyLevels(call)}>
        Copy levels
      </Button>
    </div>
  )
}

/** The call as one plain message, ready to paste into a team chat. */
function levelsText(call: DeskCall): string {
  if (!call.plan || !call.levels) return ''
  const targets = call.levels.map((l) => `${l.label} ${price(l.price)}`).join(', ')
  return `${call.contract.symbol}: entry above ${price(call.plan.entry)}, SL ${price(call.plan.stop)}. Targets ${targets}.`
}

async function copyLevels(call: DeskCall) {
  try {
    await navigator.clipboard.writeText(levelsText(call))
    toast('Levels copied')
  } catch {
    toast('Could not copy; select the levels and copy them by hand', 'error')
  }
}

function lines(call: DeskCall): DeskLine[] {
  if (!call.plan || !call.levels) return []
  const hit = new Set(call.outcome?.filled ? call.outcome.hits.map((h) => h.label) : [])
  return [
    { label: 'ENTRY', price: call.plan.entry, kind: 'entry' },
    { label: 'SL', price: call.plan.stop, kind: 'stop' },
    ...call.levels.map((l) => ({ label: l.label, price: l.price, kind: 'target' as const, hit: hit.has(l.label) })),
  ]
}

function Ladder({ call }: { call: DeskCall }) {
  const review = call.review
  const outcome = call.outcome
  if (!call.plan || !review) return null
  const hitAt = (label: string) => (outcome?.filled ? outcome.hits.find((h) => h.label === label)?.at : undefined)
  return (
    <div className={table.wrap}>
      <table className={table.table}>
        <thead>
          <tr>
            <th>Level</th>
            <th className={table.num}>Price</th>
            <th className={table.num}>NIFTY move</th>
            <th className={table.num}>Per {call.lots === 1 ? 'lot' : `${call.lots} lots`} after charges</th>
            <th className={table.num}>Reward : risk</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <b>ENTRY</b>
            </td>
            <td className={table.num}>{price(call.plan.entry)}</td>
            <td className={table.num}>{MISSING}</td>
            <td className={table.num}>{MISSING}</td>
            <td className={table.num}>{MISSING}</td>
            <td>{outcome?.filled ? `filled ${price(outcome.fill)} at ${hhmm(outcome.filledAt)}` : call.plan.atClose ? 'at the bar close' : 'waiting for the break'}</td>
          </tr>
          {review.targets.map((t) => {
            const at = hitAt(t.label)
            return (
              <tr key={t.label} className={at ? styles.hit : undefined}>
                <td>{t.label}</td>
                <td className={table.num}>{price(t.price)}</td>
                <td className={table.num}>{t.indexPoints === null ? MISSING : `${t.indexPoints > 0 ? '+' : ''}${t.indexPoints} pts${t.reach ? ` · ${t.reach}` : ''}`}</td>
                <td className={table.num} data-sign={sign(t.money.net)}>
                  {signed(t.money.net)}
                </td>
                <td className={table.num}>{t.rewardToRisk === null ? MISSING : `${t.rewardToRisk} : 1`}</td>
                <td>{at ? <Chip tone="up">hit {hhmm(at)}</Chip> : MISSING}</td>
              </tr>
            )
          })}
          <tr className={outcome?.filled && outcome.stoppedAt ? styles.stopped : undefined}>
            <td>
              <b>SL</b> −{share(review.stopFraction)}
            </td>
            <td className={table.num}>{price(call.plan.stop)}</td>
            <td className={table.num}>{MISSING}</td>
            <td className={table.num} data-sign={-1}>
              {signed(review.risk.net)}
            </td>
            <td className={table.num}>{MISSING}</td>
            <td>{outcome?.filled && outcome.stoppedAt ? <Chip tone="down">hit {hhmm(outcome.stoppedAt)}</Chip> : MISSING}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Review({ call }: { call: DeskCall }) {
  const r = call.review
  if (!r || !call.plan) return null
  const facts = [
    `Risk to the stop: ${rupees(-r.risk.net)} per ${call.lots === 1 ? 'lot' : `${call.lots} lots`} with charges (${share(r.stopFraction)} below the entry).`,
    r.impliedVol !== null && r.delta !== null ? `Implied volatility ${(r.impliedVol * 100).toFixed(1)}%, delta ${r.delta.toFixed(2)}.` : 'Volatility and delta show while the market is open.',
    r.sigmaPoints !== null ? `NIFTY's one-sigma move for the rest of today is about ${r.sigmaPoints} points; each target's move is set against it.` : null,
    `${r.hoursToExpiry} hours to expiry.`,
  ].filter((f): f is string => f !== null)
  return (
    <div className={styles.review}>
      <p className={styles.why}>
        <b>{call.script.name}:</b> {call.plan.why}.
      </p>
      <ul className={styles.facts}>
        {facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {r.notes.length > 0 && (
        <ul className={styles.warnings}>
          {r.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Outcome({ outcome, lots }: { outcome: DeskOutcome | undefined; lots: number }) {
  if (!outcome) return null
  if (!outcome.filled) return <p className={styles.line}>The entry has not triggered yet.</p>
  return (
    <>
      <p className={styles.line}>
        Filled {price(outcome.fill)} at {hhmm(outcome.filledAt)}. Best after the fill {share(outcome.bestRun)} ({price(outcome.highAfter)}), worst {share(outcome.worstDip)} (
        {price(outcome.lowAfter)}){outcome.stoppedAt ? `; stop hit at ${hhmm(outcome.stoppedAt)}` : ''}.
      </p>
      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>Book everything at</th>
              <th className={table.num}>Out at</th>
              <th>How</th>
              <th className={table.num}>Per {lots === 1 ? 'lot' : `${lots} lots`} after charges</th>
            </tr>
          </thead>
          <tbody>
            {outcome.exits.map((e) => (
              <tr key={e.label} className={e.label === outcome.bestExit ? styles.best : undefined}>
                <td>
                  {e.label}
                  {e.label === outcome.bestExit && ' (best)'}
                </td>
                <td className={table.num}>{price(e.exit)}</td>
                <td>{HOW[e.how]}</td>
                <td className={table.num} data-sign={sign(e.money.net)}>
                  {signed(e.money.net)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Backtest({ data }: { data: DeskBacktest }) {
  const best = [...data.scripts].sort((a, b) => (b.bestAverageNet ?? -Infinity) - (a.bestAverageNet ?? -Infinity))[0]
  const labels = data.scripts[0]?.levels.map((l) => l.label) ?? []
  return (
    <>
      {best?.bestAverageNet !== null && best && (
        <p className={styles.line}>
          Best on these {data.sessions} sessions: <b>{best.name}</b>, booking at {best.bestLevel}: {signed(best.bestAverageNet ?? 0)} a lot on average after charges, over{' '}
          {best.filled} trades. A small sample: read it as a guide, not a promise.
        </p>
      )}
      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr>
              <th>Script</th>
              <th className={table.num}>Triggered</th>
              <th className={table.num}>Stop before a target</th>
              {labels.map((l) => (
                <th key={l} className={table.num}>
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.scripts.map((s) => (
              <tr key={s.id}>
                <td>
                  <b>{s.name}</b>
                  <span className={styles.small}>{s.rule}</span>
                </td>
                <td className={table.num}>
                  {s.filled} of {s.tested}
                </td>
                <td className={table.num}>{share(s.stopFirstRate)}</td>
                {s.levels.map((l) => (
                  <td key={l.label} className={`${table.num} ${l.label === s.bestLevel ? styles.bestCell : ''}`}>
                    <span>reached {share(l.hitRate)}</span>
                    <span className={styles.small} data-sign={l.averageNet === null ? undefined : sign(l.averageNet)}>
                      {l.averageNet === null ? MISSING : `${signed(l.averageNet)} a lot`}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>
        Each cell: how often the target came before the stop, and the average result per lot after charges of booking everything there. {data.note} Stop{' '}
        {share(data.stopPct)} below the entry.
      </p>
    </>
  )
}

function useAlerts(call: DeskCall | undefined, key: string | undefined, voice: boolean) {
  const last = useRef<{ key?: string; seen: Seen }>({ seen: NOTHING_SEEN })
  useEffect(() => {
    if (!call) return
    // A newly opened call's history is shown, not read out; only what happens after is said.
    if (last.current.key !== key) {
      last.current = { key, seen: seen(call) }
      return
    }
    const said = alerts(last.current.seen, call)
    last.current.seen = seen(call)
    if (voice) speak(said)
  }, [call, key, voice])
}

export function Desk() {
  const [params, setParams] = useSearchParams()
  const [expiry, setExpiry] = useState<string>()
  const token = params.get('token') ?? undefined
  const script = (SCRIPTS.find((s) => s.value === params.get('script'))?.value ?? 'orb') as DeskScriptId
  const [stopPct, setStopPct] = useState<number | undefined>(20)
  const [lots, setLots] = useState<number | undefined>(1)
  // Paise while typed, as every price field holds them; rupees once sent.
  const [entry, setEntry] = useState<number>()
  const [stop, setStop] = useState<number>()
  const [calledAt, setCalledAt] = useState('09:15')
  const [manual, setManual] = useState<Pick<DeskCallRequest, 'entry' | 'stop' | 'calledAt'>>()
  const [voice, setVoice] = useState(false)
  const [testing, setTesting] = useState<number>()

  const contracts = useRequest(`contracts|${expiry ?? ''}`, () => deskContracts(expiry), 60_000)
  const request: DeskCallRequest | undefined =
    token && (script !== 'manual' || manual) ? { token, script, stopPct: (stopPct ?? 20) / 100, lots: lots ?? 1, ...(script === 'manual' ? manual : {}) } : undefined
  const callKey = request ? JSON.stringify(request) : undefined
  const call = useRequest(callKey, () => deskAnalyse(request!), REFRESH_MS)
  const backtest = useRequest(testing === undefined ? undefined : `${testing}|${stopPct}`, () => deskBacktest(SESSIONS, (stopPct ?? 20) / 100))
  useAlerts(call.data, callKey, voice)

  // The desk opens on the at-the-money call, so there is a call on screen from the first moment.
  const firstCall = contracts.data && !token ? atTheMoney(contracts.data, 'CE')?.token : undefined
  useEffect(() => {
    if (firstCall) setParams((p) => ({ ...Object.fromEntries(p), token: firstCall }), { replace: true })
  }, [firstCall, setParams])

  if (contracts.error instanceof ApiError && contracts.error.status === 404) return <Navigate to="/" replace />
  const set = (changes: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...changes }, { replace: true })
  const data = call.data
  const chosen = contracts.data?.options.find((o) => o.token === token)

  return (
    <div className={styles.page}>
      <Hero
        label="Options desk"
        kicker={<Chip tone="aurora">NIFTY options</Chip>}
        title="Options desk"
        lede="Pick the option and a script, and PolarBear works out the call: entry, stop, and targets at 10, 16.66, 25, 50, 75 and 100% above the entry, with each in rupees after charges, a review, and what happened since. It never places an order."
      />
      <div className={styles.work}>
        <div className={styles.top}>
          <Section title="Contract">
            {contracts.failed ? (
              <ErrorState message={contracts.error instanceof ApiError ? contracts.error.message : 'Could not load the NIFTY options.'} onRetry={contracts.retry} />
            ) : contracts.data ? (
              <Contracts data={contracts.data} token={token} onPick={(t) => set({ token: t })} onExpiry={setExpiry} />
            ) : (
              <Skeleton rows={8} />
            )}
          </Section>
          <Section title="Script">
            <Segmented label="Script" options={SCRIPTS} value={script} onChange={(s) => set({ script: s })} />
            <p className={styles.small}>{SCRIPTS.find((s) => s.value === script)?.label}: {RULES[script]}</p>
            <div className={styles.inputs}>
              <NumberInput label="Stop below entry (%)" value={stopPct} onChange={setStopPct} step={1} min={2} />
              <NumberInput label="Lots" value={lots} onChange={setLots} step={1} min={1} />
            </div>
            {script === 'manual' && (
              <form
                className={styles.inputs}
                onSubmit={(e) => {
                  e.preventDefault()
                  if (entry !== undefined && stop !== undefined) setManual({ entry: entry / 100, stop: stop / 100, calledAt })
                }}
              >
                <NumberInput label="Entry above" value={entry} onChange={setEntry} step={TICK_PAISE} paise />
                <NumberInput label="Stop" value={stop} onChange={setStop} step={TICK_PAISE} paise />
                <label className={styles.field}>
                  <span>Called at</span>
                  <input type="time" value={calledAt} min="09:15" max="15:30" onChange={(e) => setCalledAt(e.target.value)} />
                </label>
                <Button variant="primary" type="submit" disabled={entry === undefined || stop === undefined || stop >= entry}>
                  Work it out
                </Button>
              </form>
            )}
            <label className={styles.toggle}>
              <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} />
              Speak alerts: entry, each target and the stop as they happen
            </label>
          </Section>
        </div>
        {!token ? (
          <Section title="The call">
            <p className={styles.line}>Pick a call or put from the strikes to work out its call.</p>
          </Section>
        ) : call.failed ? (
          <ErrorState message={call.error instanceof ApiError ? call.error.message : 'Could not work out this call.'} onRetry={call.retry} />
        ) : !data ? (
          script === 'manual' && !manual ? null : <Skeleton rows={10} />
        ) : (
          <>
            <Section
              title={`${data.contract.symbol} · ${data.session}`}
              aside={
                <span className={styles.small}>
                  {data.live ? `Live, every ${REFRESH_MS / 1000} s` : 'Session closed'} · last {price(data.ltp)}
                  {data.bid !== null && data.ask !== null ? ` · bid ${price(data.bid)} ask ${price(data.ask)}` : ''} · NIFTY {price(data.spot)}
                </span>
              }
            >
              <Now call={data} />
              <DeskChart symbol={data.contract.symbol} bars={data.bars} lines={lines(data)} />
              {data.plan ? <Ladder call={data} /> : <p className={styles.line}>{data.script.name}: {data.waiting}.</p>}
            </Section>
            {data.plan && (
              <div className={styles.pair}>
                <Section title="Review before the trade">
                  <Review call={data} />
                </Section>
                <Section title="Review after the trigger">
                  <Outcome outcome={data.outcome} lots={data.lots} />
                </Section>
              </div>
            )}
          </>
        )}
        <Section
          title="Which script works best"
          aside={
            <Button variant="secondary" onClick={() => setTesting(Date.now())} disabled={backtest.data === undefined && testing !== undefined && !backtest.failed}>
              Test on the last {SESSIONS} sessions
            </Button>
          }
        >
          {testing === undefined ? (
            <p className={styles.line}>Runs every script on each recent session's at-the-money call and put, with your stop, and scores every target. The first run takes about a minute.</p>
          ) : backtest.failed ? (
            <ErrorState message={backtest.error instanceof ApiError ? backtest.error.message : 'Could not run the test.'} onRetry={backtest.retry} />
          ) : backtest.data ? (
            <Backtest data={backtest.data} />
          ) : (
            <Skeleton rows={4} />
          )}
        </Section>
        {chosen && <p className={styles.small}>Chosen: {chosen.symbol}, lot {chosen.lot}.</p>}
      </div>
    </div>
  )
}

const RULES: Record<DeskScriptId, string> = {
  orb: 'buy above the high of 09:15 to 09:30.',
  morning: "buy above the day's high at 10:30.",
  vwap: 'from 09:45, buy when a 3-minute bar closes back above VWAP after trading below it.',
  manual: 'your entry and stop, live from the time you called it.',
}
