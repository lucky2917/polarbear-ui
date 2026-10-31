// "Watch it think": one stock through core's analysis, shown as the steps it takes. The bars it
// reads, the 80% ranges it forecasts from the last price, the big-move risk it weighs, and the
// reasons it gives. Ranges and risk only; never a direction for the next 30 or 60 minutes (D-13).

import { Play } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { request } from '../data/api.ts'
import type { Analysis, Bar, CandleHistory } from '../data/contract.ts'
import { fetchAnalysis, type AnalysisResult } from '../data/models.ts'
import { formatPercent, formatPrice, formatShare, formatTime, MISSING } from '../format.ts'
import { ANALYSIS_TEXT } from '../predictions/describe.ts'
import styles from './Think.module.css'

const SHOWN_BARS = 60
const BAR_MINUTES = 5
/** CORE-SPEC 1: a big-move risk of 3% is about ten times normal. */
const ALERT_RISK = 0.03
const VIEW = { width: 640, height: 220, pad: 16 }

export type Run = { symbol: string; result?: AnalysisResult; failed?: boolean }

type Props = { symbol: string; onSymbol: (symbol: string) => void; run: Run | undefined; running: boolean; onRun: () => void; coreMs?: number }

function useBars(symbol: string): Bar[] | undefined {
  const [bars, setBars] = useState<{ symbol: string; bars: Bar[] }>()
  useEffect(() => {
    let alive = true
    request<CandleHistory>('GET', `/v0/candles/${encodeURIComponent(symbol)}?interval=5m`)
      .then((h) => alive && setBars({ symbol, bars: h.bars.slice(-SHOWN_BARS) }))
      .catch(() => alive && setBars({ symbol, bars: [] }))
    return () => {
      alive = false
    }
  }, [symbol])
  return bars?.symbol === symbol ? bars.bars : undefined
}

/** The context line and the forecast cone in one frame: minutes run left to right. */
export function coneGeometry(bars: Bar[], analysis: Analysis) {
  const price = analysis.price ?? bars.at(-1)?.c
  const horizons = [...(analysis.horizons ?? [])].sort((a, b) => a.minutes - b.minutes)
  if (price === undefined || horizons.length === 0) return null
  const lastMinutes = horizons.at(-1)!.minutes
  const totalMinutes = bars.length * BAR_MINUTES + lastMinutes
  const levels = horizons.flatMap((h) => [price * (1 + h.lowPct / 100), price * (1 + h.highPct / 100)])
  const lo = Math.min(...bars.map((b) => b.l), ...levels, price)
  const hi = Math.max(...bars.map((b) => b.h), ...levels, price)
  const span = hi - lo || 1
  const x = (minute: number) => VIEW.pad + (minute / totalMinutes) * (VIEW.width - 2 * VIEW.pad)
  const y = (value: number) => VIEW.height - VIEW.pad - ((value - lo) / span) * (VIEW.height - 2 * VIEW.pad)
  const now = bars.length * BAR_MINUTES
  const line = bars.map((b, i) => `${x((i + 1) * BAR_MINUTES)},${y(b.c)}`).join(' ')
  const upper = horizons.map((h) => `${x(now + h.minutes)},${y(price * (1 + h.highPct / 100))}`)
  const lower = horizons.map((h) => `${x(now + h.minutes)},${y(price * (1 + h.lowPct / 100))}`).reverse()
  const cone = [`${x(now)},${y(price)}`, ...upper, ...lower].join(' ')
  const middle = [`${x(now)},${y(price)}`, ...horizons.map((h) => `${x(now + h.minutes)},${y(price * (1 + h.medianPct / 100))}`)].join(' ')
  const marks = horizons.map((h) => ({ minutes: h.minutes, x: x(now + h.minutes), high: y(price * (1 + h.highPct / 100)), low: y(price * (1 + h.lowPct / 100)) }))
  return { line, cone, middle, marks, nowX: x(now), priceY: y(price), price }
}

function Step({ n, title, live, children }: { n: number; title: string; live: boolean; children: ReactNode }) {
  return (
    <li className={styles.step} data-live={live}>
      <span className={styles.stepN}>{n}</span>
      <div className={styles.stepBody}>
        <h3 className={styles.stepTitle}>{title}</h3>
        {children}
      </div>
    </li>
  )
}

export function Think({ symbol, onSymbol, run, running, onRun, coreMs }: Props) {
  const [text, setText] = useState(symbol)
  const bars = useBars(symbol)
  const result = run?.symbol === symbol ? run.result : undefined
  const analysis = result?.state === 'ready' ? result.analysis : undefined
  const ok = analysis?.status === 'ok' ? analysis : undefined
  const geometry = ok && bars && bars.length > 0 ? coneGeometry(bars, ok) : null
  const problem = run?.symbol === symbol && run.failed
    ? ANALYSIS_TEXT.core_unavailable
    : result && result.state !== 'ready'
      ? ANALYSIS_TEXT[result.state]
      : analysis && analysis.status !== 'ok'
        ? ANALYSIS_TEXT[analysis.status]
        : undefined

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = text.trim().toUpperCase()
    if (next && next !== symbol) onSymbol(next)
    else onRun()
  }

  return (
    <section className={styles.think} aria-label="Watch our models think">
      <form className={styles.controls} onSubmit={submit}>
        <input className={styles.input} value={text} aria-label="Symbol" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={running}>
          <Play size={14} strokeWidth={1.5} aria-hidden="true" />
          {running ? 'Running our models' : 'Run our models'}
        </Button>
        {coreMs !== undefined && <span className={styles.hint}>The last run took {(coreMs / 1000).toFixed(1)} s</span>}
      </form>

      <ol className={styles.steps}>
        <Step n={1} title={`Reads the last 512 five-minute bars of ${symbol}`} live={running}>
          <p className={styles.caption}>The last {SHOWN_BARS} are drawn here.</p>
        </Step>
        <Step n={2} title="Forecasts the 80% range of the next 30 and 60 minutes" live={running}>
          <p className={styles.caption}>Chronos-2, fine-tuned on NSE bars. Eight times in ten the price ended inside these ranges on unseen data.</p>
        </Step>
        <Step n={3} title="Weighs the chance of a big move in the next 30 minutes" live={running}>
          <p className={styles.caption}>A LightGBM model on 31 intraday inputs.</p>
        </Step>
        <Step n={4} title="Says why" live={running}>
          <p className={styles.caption}>The facts behind the call, in core's order.</p>
        </Step>
      </ol>

      <div className={styles.canvas} data-running={running}>
        <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} className={styles.svg} role="img" aria-label={geometry ? `${symbol}: recent bars and the forecast ranges` : `${symbol}: no forecast drawn`}>
          {geometry ? (
            <>
              <polygon points={geometry.cone} className={styles.cone} />
              <polyline points={geometry.middle} className={styles.middle} />
              <polyline points={geometry.line} className={styles.line} />
              <line x1={geometry.nowX} x2={geometry.nowX} y1={VIEW.pad} y2={VIEW.height - VIEW.pad} className={styles.now} />
              <circle cx={geometry.nowX} cy={geometry.priceY} r={3.5} className={styles.dot} />
              {geometry.marks.map((m) => (
                <g key={m.minutes}>
                  <line x1={m.x} x2={m.x} y1={m.high} y2={m.low} className={styles.mark} />
                  <text x={m.x} y={VIEW.height - 2} className={styles.markText}>+{m.minutes} min</text>
                </g>
              ))}
            </>
          ) : (
            bars && bars.length > 0 && (
              <polyline
                points={bars.map((b, i) => {
                  const lo = Math.min(...bars.map((x) => x.l))
                  const hi = Math.max(...bars.map((x) => x.h))
                  const x = VIEW.pad + (i / Math.max(bars.length - 1, 1)) * (VIEW.width * 0.8 - VIEW.pad)
                  const y = VIEW.height - VIEW.pad - ((b.c - lo) / (hi - lo || 1)) * (VIEW.height - 2 * VIEW.pad)
                  return `${x},${y}`
                }).join(' ')}
                className={styles.line}
              />
            )
          )}
        </svg>
        {!run && !running && <p className={styles.overlay}>Run our models to see the forecast drawn over the bars.</p>}
        {problem && <p className={styles.overlay}>{problem}</p>}
      </div>

      {ok && (
        <div className={styles.readout}>
          <dl className={styles.facts}>
            {[...(ok.horizons ?? [])].sort((a, b) => a.minutes - b.minutes).map((h) => (
              <div key={h.minutes}>
                <dt>Next {h.minutes} min, 80% range</dt>
                <dd>
                  {formatPercent(h.lowPct)} to {formatPercent(h.highPct)}
                  {ok.price !== undefined && <span className={styles.muted}> · {formatPrice(ok.price * (1 + h.lowPct / 100))} to {formatPrice(ok.price * (1 + h.highPct / 100))}</span>}
                </dd>
              </div>
            ))}
            <div>
              <dt>Big-move risk, next 30 min</dt>
              <dd>
                {ok.shockRisk30 === undefined ? MISSING : formatShare(ok.shockRisk30)}
                {ok.shockRisk30 !== undefined && (
                  <span className={styles.riskBar} aria-hidden="true">
                    <span className={styles.riskFill} data-alert={ok.shockRisk30 >= ALERT_RISK} style={{ width: `${Math.min(100, (ok.shockRisk30 / (ALERT_RISK * 2)) * 100)}%` }} />
                    <span className={styles.riskMark} />
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>Chance to beat the 500 today</dt>
              <dd>{ok.pBeatMarketToday === undefined ? MISSING : formatShare(ok.pBeatMarketToday)}</dd>
            </div>
          </dl>
          <ul className={styles.reasons} aria-label="Reasons">
            {(ok.reasons ?? []).map((r, i) => (
              <li key={i}>
                <span className={styles.kind}>{r.kind}</span>
                {r.sign && <span className={styles.sign}>{r.sign}</span>}
                {r.text}
              </li>
            ))}
          </ul>
          <p className={styles.stamp}>
            {ok.model ?? MISSING} · bar {ok.asofT ? formatTime(ok.asofT).slice(0, 5) : MISSING} IST · computed {formatTime(ok.computedT)}
            {ok.cached && ' · cached'}
          </p>
        </div>
      )}
    </section>
  )
}

export async function runAnalysis(symbol: string): Promise<Run> {
  try {
    return { symbol, result: await fetchAnalysis(symbol) }
  } catch {
    return { symbol, failed: true }
  }
}
