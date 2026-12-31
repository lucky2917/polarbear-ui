// UI-SPEC 7.18: once, right after onboarding, four stops around the shell; Help replays it. UI-SPEC 7.2a: the
// cockpit's coach marks for a first paper trade use the same spotlight.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../components/Button.tsx'
import { useValue } from '../data/live.ts'
import { ValueStore } from '../data/store.ts'
import styles from './Tour.module.css'

const CARD_WIDTH = 300
const MARGIN = 12

type Stop = { target: string; title: string; line: string }
export type TourName = 'shell' | 'trade'

const TOURS: Record<TourName, { key: string; stops: Stop[] }> = {
  shell: {
    key: 'pb-tour',
    stops: [
      { target: 'search', title: 'Search anything', line: 'Press / to find a symbol, a page or an action.' },
      { target: 'credits', title: 'Your credits', line: 'Your balance lives here. Questions, strategy drafts, backtests and Trade reviews spend from it.' },
      { target: 'help', title: 'Help, any time', line: 'Keyboard shortcuts and this tour are always here.' },
      { target: 'mode', title: 'Dashboard or Terminal', line: 'Dashboard gives each service its own page. Terminal puts trading on one screen. Switch any time.' },
    ],
  },
  trade: {
    key: 'pb-coach',
    stops: [
      { target: 'watch-row', title: 'Pick a stock', line: 'Choose any row. The chart, the ticket and the depth follow it.' },
      { target: 'ticket-qty', title: 'Set the quantity', line: 'Paper money only. The ticket shows the charges and your risk limits before you place it.' },
      { target: 'ticket-submit', title: 'Place your first paper trade', line: 'The status then shows each step until it fills.' },
    ],
  },
}

/** The tour on screen, if any. */
export const tourOpen = new ValueStore<TourName | undefined>(undefined)

/** Set when onboarding finishes in this tab: the cockpit then coaches a first trade (D-68). */
export const firstRun = new ValueStore(false)

/** Opens a tour; `once` leaves it closed for someone who has finished or skipped it before. */
export function startTour(name: TourName = 'shell', { once = false } = {}): void {
  if (tourOpen.get() || (once && localStorage.getItem(TOURS[name].key) === 'done')) return
  tourOpen.set(name)
}

function end(name: TourName): void {
  localStorage.setItem(TOURS[name].key, 'done')
  tourOpen.set(undefined)
}

const control = (target: string) => document.querySelector<HTMLElement>(`[data-tour="${target}"]`)

export function Tour() {
  const open = useValue(tourOpen)
  return open ? <Stops key={open} name={open} /> : null
}

function Stops({ name }: { name: TourName }) {
  const ref = useRef<HTMLDialogElement>(null)
  // A stop whose control is hidden at this width is left out.
  const [stops] = useState(() => TOURS[name].stops.filter((s) => (control(s.target)?.getClientRects().length ?? 0) > 0))
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<DOMRect>()
  const stop = stops[index]

  useEffect(() => {
    if (stops.length === 0) end(name)
    else ref.current?.showModal()
  }, [stops, name])

  useLayoutEffect(() => {
    if (!stop) return
    const measure = () => setBox(control(stop.target)?.getBoundingClientRect())
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [stop])

  if (!stop) return null
  const last = index === stops.length - 1
  const below = box ? box.bottom + MARGIN : 0
  const left = box ? Math.max(MARGIN, Math.min(box.left + box.width / 2 - CARD_WIDTH / 2, innerWidth - CARD_WIDTH - MARGIN)) : 0

  return (
    <dialog
      ref={ref}
      className={styles.tour}
      aria-label={name === 'shell' ? 'Tour' : 'First paper trade'}
      onCancel={(e) => {
        e.preventDefault()
        end(name)
      }}
    >
      {box && (
        <>
          <div className={styles.spotlight} style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8 }} />
          <section key={stop.target} className={styles.card} style={{ top: below, left, width: Math.min(CARD_WIDTH, innerWidth - 2 * MARGIN) }} aria-labelledby="tour-title">
            <p className={styles.count}>{index + 1} of {stops.length}</p>
            <h2 id="tour-title" className={styles.title}>{stop.title}</h2>
            <p className={styles.line}>{stop.line}</p>
            <div className={styles.actions}>
              <Button variant="primary" autoFocus onClick={() => (last ? end(name) : setIndex(index + 1))}>{last ? 'Done' : 'Next'}</Button>
              <Button variant="ghost" onClick={() => end(name)}>{name === 'shell' ? 'Skip tour' : 'Skip'}</Button>
            </div>
          </section>
        </>
      )}
    </dialog>
  )
}
