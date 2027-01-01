// D-103: every Morning Edge session since 2021 on one screen, one square a day, gain or loss by its tone and its
// triangle. A square opens its day; the arrow keys walk the days, so the whole record is one stop for the keyboard.

import { useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import { arrow, formatBps, formatSession, sessionWeekday } from '../format.ts'
import { HISTORY_KINDS } from './describe.ts'
import type { Band, Square } from './heatmap.ts'
import styles from './Heatmap.module.css'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const dayHref = (session: string) => `/predictions/history?session=${session}`
const words = (s: Square) => `${sessionWeekday(s.session)} ${formatSession(s.session)}, ${HISTORY_KINDS[s.kind].label.toLowerCase()}: ${arrow(s.netBps)} ${formatBps(s.netBps)} after charges`

type Tip = { square: Square; x: number; y: number; below: boolean }

function Legend() {
  return (
    <div className={styles.legend} aria-hidden="true">
      <span>Loss</span>
      {[4, 3, 2, 1].map((level) => <span key={`d${level}`} className={styles.swatch} data-sign="-1" data-level={level} />)}
      {[1, 2, 3, 4].map((level) => <span key={`u${level}`} className={styles.swatch} data-sign="1" data-level={level} />)}
      <span>Gain</span>
      <span className={styles.legendNote}>Stronger tone, bigger day: steps at 0.25%, 0.50% and 1.00%</span>
    </div>
  )
}

export function Heatmap({ bands, chosen }: { bands: Band[]; chosen?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<Tip>()
  const [current, setCurrent] = useState(() => chosen ?? bands[0]?.squares.at(-1)?.session)
  const all = new Map(bands.flatMap((b) => b.squares.map((s) => [s.session, s] as const)))

  function point(target: EventTarget) {
    const el = (target as HTMLElement).closest<HTMLElement>('a[data-session]')
    const square = el && all.get(el.dataset.session!)
    if (!el || !square || !box.current) return setTip(undefined)
    const a = el.getBoundingClientRect()
    const b = box.current.getBoundingClientRect()
    const below = a.top - b.top < 72
    setTip({ square, x: Math.min(Math.max(a.left - b.left + a.width / 2, 120), b.width - 120), y: below ? a.bottom - b.top + 8 : a.top - b.top - 8, below })
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const from = (event.target as HTMLElement).closest<HTMLElement>('a[data-session]')
    if (!from) return
    const band = from.closest('section')!
    const squares = [...band.querySelectorAll<HTMLElement>('a[data-session]')]
    const at = squares.indexOf(from)
    const same = (dx: number) => squares.find((s) => s.dataset.week === from.dataset.week && Number(s.dataset.weekday) === Number(from.dataset.weekday) + dx)
    const next =
      event.key === 'ArrowRight' ? squares[at + 1]
      : event.key === 'ArrowLeft' ? squares[at - 1]
      : event.key === 'ArrowDown' ? same(1)
      : event.key === 'ArrowUp' ? same(-1)
      : event.key === 'Home' ? squares[0]
      : event.key === 'End' ? squares.at(-1)
      : undefined
    if (!next) return
    event.preventDefault()
    setCurrent(next.dataset.session)
    next.focus()
  }

  return (
    <div
      ref={box}
      className={styles.heatmap}
      onPointerOver={(e: PointerEvent) => point(e.target)}
      onPointerLeave={() => setTip(undefined)}
      onFocus={(e: FocusEvent) => point(e.target)}
      onBlur={() => setTip(undefined)}
      onKeyDown={onKey}
    >
      <Legend />
      {bands.map((band, i) => {
        const firstOfYear = i === 0 || bands[i - 1].year !== band.year
        return (
          <section key={`${band.year}|${band.kind}`} className={styles.band} data-kind={band.kind} aria-label={`${HISTORY_KINDS[band.kind].label} days in ${band.year}`}>
            <h3 className={styles.bandName}>
              {firstOfYear && <span className={styles.year}>{band.year}</span>}
              <span className={styles.kind}>{HISTORY_KINDS[band.kind].label}</span>
            </h3>
            <div className={styles.grid} data-months={i === 0 || undefined}>
              {i === 0 &&
                band.months.map((m) => (
                  <span key={m.month} className={styles.month} style={{ '--week': m.week + 1 } as CSSProperties} aria-hidden="true">
                    {MONTHS[m.month]}
                  </span>
                ))}
              {band.rows.map((month, row) => (
                <span key={`row-${month}`} className={styles.rowName} style={{ '--row': row + 1 } as CSSProperties} aria-hidden="true">
                  {MONTHS[month]}
                </span>
              ))}
              {band.squares.map((s) => (
                <Link
                  key={s.session}
                  to={dayHref(s.session)}
                  className={styles.square}
                  data-session={s.session}
                  data-week={s.week}
                  data-weekday={s.weekday}
                  data-sign={Math.sign(s.netBps)}
                  data-level={s.level}
                  aria-current={s.session === chosen ? 'date' : undefined}
                  aria-label={words(s)}
                  tabIndex={s.session === current ? 0 : -1}
                  style={{ '--week': s.week + 1, '--weekday': s.weekday + 2, '--row': s.row + 1, '--nth': s.nth + 2 } as CSSProperties}
                />
              ))}
            </div>
          </section>
        )
      })}
      {tip && (
        <div className={styles.tip} data-below={tip.below || undefined} style={{ left: tip.x, top: tip.y }} aria-hidden="true">
          <span className={styles.tipDay}>{sessionWeekday(tip.square.session)} {formatSession(tip.square.session)} · {HISTORY_KINDS[tip.square.kind].label}</span>
          <span className={styles.tipNet} data-sign={Math.sign(tip.square.netBps)}>{arrow(tip.square.netBps)} {formatBps(tip.square.netBps)}</span>
          <span className={styles.tipNote}>after charges · opens the day</span>
        </div>
      )}
    </div>
  )
}
