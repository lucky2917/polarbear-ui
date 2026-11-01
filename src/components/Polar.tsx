import { useEffect, useId, useRef, type CSSProperties, type RefObject } from 'react'
import styles from './Polar.module.css'

export type PolarState = 'idle' | 'listening' | 'thinking' | 'waiting' | 'found' | 'unsure' | 'error'

type Props = {
  state?: PolarState
  size?: number
  /** Where the eyes look, each axis from -1 to 1; the thinking log points them at its live line. */
  look?: { x: number; y: number }
  /** The eyes follow the pointer anywhere on the page (the landing hero). */
  followPointer?: boolean
  /** Names Polar for screen readers; without it Polar is decoration beside text that says the same. */
  label?: string
  className?: string
}

const clamp = (n: number) => Math.max(-1, Math.min(1, n))

function useFollowPointer(ref: RefObject<SVGSVGElement | null>, on: boolean) {
  useEffect(() => {
    const svg = ref.current
    if (!on || !svg) return
    let frame = 0
    function onMove(event: PointerEvent) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = svg!.getBoundingClientRect()
        const reach = Math.max(box.width * 4, 320)
        svg!.style.setProperty('--look-x', String(clamp((event.clientX - (box.left + box.width / 2)) / reach)))
        svg!.style.setProperty('--look-y', String(clamp((event.clientY - (box.top + box.height / 2)) / reach)))
      })
    }
    addEventListener('pointermove', onMove)
    return () => {
      removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [ref, on])
}

/** UI-SPEC 5.5: Polar, the AI's face, in line art with an aurora rim light. */
export function Polar({ state = 'idle', size = 96, look, followPointer = false, label, className }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const rim = `polar-rim-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  useFollowPointer(ref, followPointer)
  const style = look ? ({ '--look-x': clamp(look.x), '--look-y': clamp(look.y) } as CSSProperties) : undefined

  return (
    <svg
      ref={ref}
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={[styles.polar, className].filter(Boolean).join(' ')}
      data-state={state}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={rim} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" className={styles.stopA} />
          <stop offset="1" className={styles.stopB} />
        </linearGradient>
      </defs>
      <g className={styles.figure}>
        <path className={styles.shoulders} d="M12 119 C18 99 36 90 60 90 C84 90 102 99 108 119" />
        <path className={styles.shoulderRim} stroke={`url(#${rim})`} d="M72 91.5 C88 94 101 102 106 116" />
        <g className={styles.head}>
          <g className={styles.earLeft}>
            <path className={styles.line} d="M35.5 36 A10 10 0 1 1 49 24.5" />
            <path className={styles.facet} d="M38.5 32 A5 5 0 1 1 45.5 26.5" />
          </g>
          <g className={styles.earRight}>
            <path className={styles.line} d="M84.5 36 A10 10 0 1 0 71 24.5" />
            <path className={styles.facet} d="M81.5 32 A5 5 0 1 0 74.5 26.5" />
          </g>
          <path className={styles.face} d="M60 21 L78 27 L87 44 L85 64 L73 80 L60 85 L47 80 L35 64 L33 44 L42 27 Z" />
          <path className={styles.facet} d="M42 27 L50 45 L60 40 L70 45 L78 27 M33 44 L50 45 M87 44 L70 45 M35 64 L50 58 M85 64 L70 58" />
          <path className={styles.snout} d="M50 58 L60 54 L70 58 L68 70 L60 75 L52 70 Z" />
          <path className={styles.nose} d="M55.5 60.5 L64.5 60.5 L60 65.5 Z" />
          <path className={styles.line} d="M60 65.5 L60 69 M56 71.5 Q60 73.5 64 71.5" />
          <g className={styles.eyes}>
            <circle className={styles.eye} cx="49" cy="49.5" r="2.4" />
            <circle className={styles.eye} cx="71" cy="49.5" r="2.4" />
          </g>
          <path className={styles.rim} stroke={`url(#${rim})`} d="M61 18.5 L80 25 L89.5 43.5 L87.5 65 L74.5 82" />
        </g>
      </g>
    </svg>
  )
}
