// "How today's picks were made": the Morning Edge's real facts as a funnel the live score flows out of.

import { useLayoutEffect, useRef, useState } from 'react'
import { CountUp } from '../../components/CountUp.tsx'
import type { EdgeDay, EdgeLive, SessionScore } from '../../data/contract.ts'
import { formatBps, formatPercent, formatQty, formatSession, formatShare, formatTime, MISSING } from '../../format.ts'
import { EDGE_LISTS, istToday } from '../describe.ts'
import { buildFunnel, type Tile } from './funnel.ts'
import styles from './Funnel.module.css'

const HEIGHT = 480
// Said in other words than the status line above the funnel, which the page already shows.
const GAP_CHECK: Partial<Record<EdgeDay['status'], string>> = {
  preview: 'Runs at 09:06:15 on the pre-open prices',
  final: 'Ran on the pre-open prices',
  final_unchecked: 'Not gap-checked',
}
const WIDE = 760
const movePercent = (move: number) => formatPercent(move * 100)

/** The funnel's columns, in px of its own width. */
function geometry(w: number) {
  const mid = HEIGHT / 2
  return {
    ranked: { x: 0, w: w * 0.17 },
    gap: { x: w * 0.19, w: w * 0.13 },
    lists: { x: w * 0.36, w: w * 0.4 },
    score: { x: w * 0.8, w: w * 0.2 },
    mid,
    leadersY: 0,
    laggardsY: mid + 8,
    listH: mid - 8,
  }
}

/** A filled band between two vertical spans, eased like a stream; with `from`, held straight from there to the first span. */
function band(x1: number, top1: number, bottom1: number, x2: number, top2: number, bottom2: number, from = x1) {
  const mx = (x1 + x2) / 2
  return `M ${from} ${top1} H ${x1} C ${mx} ${top1}, ${mx} ${top2}, ${x2} ${top2} L ${x2} ${bottom2} C ${mx} ${bottom2}, ${mx} ${bottom1}, ${x1} ${bottom1} H ${from} Z`
}

const spine = (x1: number, y1: number, x2: number, y2: number) => {
  const mx = (x1 + x2) / 2
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
}

function Streams({ width, live }: { width: number; live: boolean }) {
  const g = geometry(width)
  const picksTop = g.mid - 54
  const picksBottom = g.mid + 54
  const ranked = g.ranked.x + g.ranked.w
  const split = g.gap.x + g.gap.w
  const listsEnd = g.lists.x + g.lists.w
  const leadersMid = g.leadersY + g.listH / 2
  const laggardsMid = g.laggardsY + g.listH / 2
  const flows = [
    spine(ranked, g.mid, split, g.mid - 24),
    spine(split, g.mid - 27, g.lists.x, leadersMid),
    spine(split, g.mid + 27, g.lists.x, laggardsMid),
    spine(listsEnd, leadersMid, g.score.x, g.mid - 20),
    spine(listsEnd, laggardsMid, g.score.x, g.mid + 20),
  ]
  return (
    <svg className={styles.streams} width={width} height={HEIGHT} aria-hidden="true">
      <defs>
        <linearGradient id="funnel-aurora" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={width} y2="0">
          <stop offset="0" className={styles.stopA} />
          <stop offset="1" className={styles.stopB} />
        </linearGradient>
      </defs>
      <path className={styles.band} d={band(ranked, 8, HEIGHT - 8, split, picksTop, picksBottom, 0)} />
      <path className={styles.drop} d={band(g.gap.x + g.gap.w * 0.35, g.mid + 30, g.mid + 38, g.gap.x + g.gap.w * 0.5, HEIGHT - 70, HEIGHT - 62)} />
      <path className={styles.band} data-list="buy" d={band(split, picksTop, g.mid - 2, g.lists.x, g.leadersY + 8, g.leadersY + g.listH - 8)} />
      <path className={styles.band} data-list="sell" d={band(split, g.mid + 2, picksBottom, g.lists.x, g.laggardsY + 8, g.laggardsY + g.listH - 8)} />
      <path className={styles.band} data-list="buy" d={band(listsEnd, g.leadersY + 30, g.leadersY + g.listH - 30, g.score.x, g.mid - 70, g.mid - 2)} data-live={live || undefined} />
      <path className={styles.band} data-list="sell" d={band(listsEnd, g.laggardsY + 30, g.laggardsY + g.listH - 30, g.score.x, g.mid + 2, g.mid + 70)} data-live={live || undefined} />
      {flows.slice(0, live ? flows.length : 3).map((d, i) => (
        <g key={d} className={styles.flow}>
          {[0, 1, 2].map((k) => (
            <circle key={k} r="2.5">
              <animateMotion dur={`${2.6 + i * 0.2}s`} begin={`${k * 0.9 + i * 0.3}s`} repeatCount="indefinite" path={d} />
            </circle>
          ))}
        </g>
      ))}
    </svg>
  )
}

/** One mark a pick in the call's order, tinted by its move once the live score sends it; the board above names them. */
function Strip({ side, tiles, locked }: { side: 'buy' | 'sell'; tiles: Tile[]; locked: number }) {
  const moved = tiles.filter((t) => t.right !== undefined)
  return (
    <section className={styles.list} aria-label={EDGE_LISTS[side].title} data-list={side}>
      <h4>
        {formatQty(tiles.length + locked)} {EDGE_LISTS[side].title.toLowerCase()} <span>{EDGE_LISTS[side].subtitle}</span>
      </h4>
      <ol className={styles.strip} aria-hidden="true">
        {tiles.map((t) => (
          <li key={t.symbol} data-sign={t.move === undefined ? undefined : Math.sign(t.move)} data-right={t.right} title={t.symbol} />
        ))}
        {Array.from({ length: locked }, (_, i) => <li key={`locked-${i}`} data-locked />)}
      </ol>
      <p className={styles.stripNote}>
        {moved.length > 0 ? `${moved.filter((t) => t.right).length} of ${moved.length} right so far` : `Chances ${formatShare(Math.min(...tiles.map((t) => t.chance)), 0)} to ${formatShare(Math.max(...tiles.map((t) => t.chance)), 0)}`}
        {locked > 0 && `, ${formatQty(locked)} more with Pro`}
      </p>
    </section>
  )
}

function Official({ official }: { official: SessionScore }) {
  return (
    <div className={styles.score}>
      <p className={styles.eyebrow}>Official score</p>
      <p className={styles.net} data-sign={Math.sign(official.netBps)}>
        <CountUp value={official.netBps} format={formatBps} />
      </p>
      <p className={styles.netCaption}>net per trade after 0.106% of charges</p>
      <p className={styles.counts}>
        Outperformers above the market {formatShare(official.buysBeat, 0)}, underperformers below it {formatShare(official.sellsLagged, 0)}
      </p>
      <p className={styles.asOf}>From NSE's official open and close.</p>
    </div>
  )
}

function Score({ funnel, official }: { funnel: NonNullable<ReturnType<typeof buildFunnel>>; official?: SessionScore }) {
  const s = funnel.score
  if (official) return <Official official={official} />
  if (!s) {
    return (
      <div className={styles.score}>
        <p className={styles.eyebrow}>Live score</p>
        <p className={styles.waiting}>{funnel.waiting ?? 'Live score needs market data.'}</p>
      </div>
    )
  }
  const bars = [
    { label: 'Outperform', value: s.leadersMove },
    { label: 'The 500', value: s.average },
    { label: 'Underperform', value: s.laggardsMove },
  ]
  const scale = Math.max(0.005, ...bars.map((b) => Math.abs(b.value)))
  const count = (share: number | undefined, n: number) => (share === undefined ? MISSING : formatQty(Math.round(share * n)))
  return (
    <div className={styles.score} key={s.asOfT}>
      <p className={styles.eyebrow}>Live score</p>
      <p className={styles.net} data-sign={Math.sign(s.netBps)}>
        <CountUp value={s.netBps} format={formatBps} />
      </p>
      <p className={styles.netCaption}>net per trade after 0.106% of charges</p>
      <ul className={styles.bars} aria-label="Moves since the open">
        {bars.map((b) => (
          <li key={b.label}>
            <span>{b.label}</span>
            <span className={styles.track}><span className={styles.bar} data-sign={Math.sign(b.value)} style={{ width: `${(Math.abs(b.value) / scale) * 50}%` }} /></span>
            <span data-sign={Math.sign(b.value)}>{movePercent(b.value)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.counts}>
        {count(s.leadersBeating, funnel.leaders.length)} of {formatQty(funnel.leaders.length)} outperformers ahead, {count(s.laggardsLagging, funnel.laggards.length)} of{' '}
        {formatQty(funnel.laggards.length)} underperformers behind
      </p>
      <p className={styles.asOf}>as of {formatTime(s.asOfT)}</p>
    </div>
  )
}

type Props = { edge: EdgeDay; live?: EdgeLive; official?: SessionScore }

/** How the session's picks were made, with the live score, or the official one once it exists, flowing out of them. */
export function Funnel({ edge, live, official }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = frame.current
    if (!el) return
    const resize = new ResizeObserver(() => setWidth(el.clientWidth))
    resize.observe(el)
    return () => resize.disconnect()
  }, [])
  const [today] = useState(() => istToday(Date.now()))
  const funnel = buildFunnel(edge, live)
  if (!funnel) return null
  const title = edge.session === today ? "How today's picks were made" : 'How these picks were made'
  const wide = width >= WIDE
  const g = geometry(width)
  const place = (x: number, w: number, y = 0, h = HEIGHT) => (wide ? { left: x, width: w, top: y, height: h } : undefined)
  return (
    <section className={styles.funnel} aria-label={title}>
      <header className={styles.head}>
        <h3>{title}</h3>
        <p>From the Morning Edge's own file; {official ? "the official score from NSE's open and close" : 'the live score flows in from prices since the open'}.</p>
      </header>
      <div ref={frame} className={styles.frame} data-wide={wide || undefined} style={wide ? { height: HEIGHT } : undefined}>
        {wide && <Streams width={width} live={funnel.score !== undefined || official !== undefined} />}
        <div className={styles.ranked} style={place(g.ranked.x, g.ranked.w)}>
          <p className={styles.eyebrow}>Ranked</p>
          <p className={styles.big}>{formatQty(funnel.ranked)}</p>
          <p>stocks ranked by the model</p>
          <p className={styles.quiet}>NSE data through {formatSession(funnel.dataThrough)}</p>
        </div>
        <div className={styles.gap} style={place(g.gap.x, g.gap.w)}>
          <p className={styles.eyebrow}>Gap check</p>
          <p className={styles.quiet}>{GAP_CHECK[edge.status]}</p>
          {funnel.dropped.length === 0 ? (
            <p className={styles.quiet}>No pick dropped</p>
          ) : (
            <ul className={styles.dropped} aria-label="Dropped by the gap check">
              {funnel.dropped.map((d) => (
                <li key={d.symbol}>
                  <span className={styles.mono}>{d.symbol}</span>
                  <span data-sign={Math.sign(d.gapPct)}>{formatPercent(d.gapPct)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.lists} style={place(g.lists.x, g.lists.w)}>
          <Strip side="buy" tiles={funnel.leaders} locked={funnel.lockedLeaders} />
          <Strip side="sell" tiles={funnel.laggards} locked={funnel.lockedLaggards} />
        </div>
        <div className={styles.scoreCol} style={place(g.score.x, g.score.w)}>
          <Score funnel={funnel} official={official} />
        </div>
      </div>
      {!official && <p className={styles.caption}>Live, unofficial; the official score uses NSE's open and close after 17:45.</p>}
    </section>
  )
}
