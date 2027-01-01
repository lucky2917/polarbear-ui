import { useId } from 'react'
import large from '../assets/brand/bear-large.webp'
import small from '../assets/brand/bear-small.webp'
import styles from './Logo.module.css'

export type MarkState = 'idle' | 'listening' | 'thinking' | 'waiting' | 'found' | 'unsure' | 'error'

type MarkProps = {
  state?: MarkState
  size?: number
  /** Names the mark for screen readers; without it the mark is decoration beside text that says the same. */
  label?: string
  className?: string
}

// The bear is cut from a public domain photograph: "Polar bear walking along the coast", Susanne Miller, U.S. Fish and
// Wildlife Service. Its size here is the cut-out's own.
const BEAR = { width: 821, height: 536 }
const RISE = 64
const LINE = 'M130 356L268 250L380 322L552 10'
const HEAD = 'M440 16L560 -12L578 110'
// Drawn smaller than this, the chart needs a heavier line to stay readable, and the small photograph is sharper.
const SMALL = 80

/**
 * UI-SPEC 5.5: PolarBear's mark, a polar bear with a rising chart through its middle whose arrow breaks out above its
 * back. The chart draws itself while the AI works, so the mark stands for the AI wherever the AI answers.
 */
export function Mark({ state = 'idle', size = 24, label, className }: MarkProps) {
  const cut = `mark-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const height = BEAR.height + RISE
  const chart = (
    <>
      <path className={styles.line} d={LINE} pathLength={1} />
      <path className={styles.head} d={HEAD} />
    </>
  )
  return (
    <svg
      viewBox={`0 ${-RISE} ${BEAR.width} ${height}`}
      width={Math.round((size * BEAR.width) / height)}
      height={size}
      className={[styles.mark, className].filter(Boolean).join(' ')}
      data-state={state}
      data-small={size < SMALL || undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* The gap around the chart is cut out of the photograph, so the mark sits on any surface. */}
      <mask id={cut}>
        <rect y={-RISE} width={BEAR.width} height={height} fill="#fff" />
        <g className={styles.gap}>{chart}</g>
      </mask>
      <image href={size < SMALL ? small : large} width={BEAR.width} height={BEAR.height} mask={`url(#${cut})`} />
      <g className={styles.chart}>{chart}</g>
    </svg>
  )
}

/** The mark with the name, as every page's top carries it. */
export function Logo({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <span className={[styles.logo, className].filter(Boolean).join(' ')} style={{ fontSize: Math.round(size * 0.6) }}>
      <Mark size={size} />
      <span className={styles.word}>PolarBear</span>
    </span>
  )
}
