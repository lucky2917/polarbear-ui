// UI-SPEC 7.18: once, right after onboarding, three stops around the shell. Help replays it.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../components/Button.tsx'
import { useValue } from '../data/live.ts'
import { ValueStore } from '../data/store.ts'
import styles from './Tour.module.css'

const DONE_KEY = 'pb-tour'
const CARD_WIDTH = 300
const MARGIN = 12

const STOPS = [
  { target: 'search', title: 'Search anything', line: 'Press / to find a symbol, a page or an action.' },
  { target: 'credits', title: 'Your credits', line: 'Your balance lives here. Every button that spends credits shows its cost before you press it.' },
  { target: 'help', title: 'Help, any time', line: 'Keyboard shortcuts and this tour are always here.' },
]

const tourOpen = new ValueStore(false)

/** Opens the tour; `once` leaves it closed for someone who has finished or skipped it before. */
export function startTour({ once = false } = {}): void {
  if (once && localStorage.getItem(DONE_KEY) === 'done') return
  tourOpen.set(true)
}

function end(): void {
  localStorage.setItem(DONE_KEY, 'done')
  tourOpen.set(false)
}

const control = (target: string) => document.querySelector<HTMLElement>(`[data-tour="${target}"]`)

export function Tour() {
  const open = useValue(tourOpen)
  return open ? <Stops /> : null
}

function Stops() {
  const ref = useRef<HTMLDialogElement>(null)
  // A stop whose control is hidden at this width is left out.
  const [stops] = useState(() => STOPS.filter((s) => (control(s.target)?.getClientRects().length ?? 0) > 0))
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState<DOMRect>()
  const stop = stops[index]

  useEffect(() => {
    if (stops.length === 0) end()
    else ref.current?.showModal()
  }, [stops])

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
      aria-label="Tour"
      onCancel={(e) => {
        e.preventDefault()
        end()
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
              <Button variant="primary" autoFocus onClick={() => (last ? end() : setIndex(index + 1))}>{last ? 'Done' : 'Next'}</Button>
              <Button variant="ghost" onClick={end}>Skip tour</Button>
            </div>
          </section>
        </>
      )}
    </dialog>
  )
}
