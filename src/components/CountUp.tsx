import { useEffect, useRef } from 'react'
import { reducedMotion } from './motion.ts'
import styles from './CountUp.module.css'

const COUNT_MS = 1200

type Props = { value: number; format: (n: number) => string; className?: string }

/**
 * UI-SPEC 5.6: counts up to `value` once it is first in view, and from the shown value to a new one after.
 * Screen readers and tests read the value itself throughout; `format` must be stable across renders.
 */
export function CountUp({ value, format, className }: Props) {
  const shown = useRef<HTMLSpanElement>(null)
  const from = useRef(0)
  const started = useRef(false)

  useEffect(() => {
    const el = shown.current!
    let frame = 0
    function run() {
      if (reducedMotion()) {
        el.textContent = format(value)
        from.current = value
        return
      }
      const begin = performance.now()
      const start = from.current
      const step = (now: number) => {
        const k = Math.min(1, (now - begin) / COUNT_MS)
        const current = k === 1 ? value : start + (value - start) * (1 - (1 - k) ** 4)
        el.textContent = format(current)
        from.current = current
        if (k < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    if (started.current) {
      run()
      return () => cancelAnimationFrame(frame)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      started.current = true
      run()
    }, { threshold: 0.4 })
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [value, format])

  return (
    <span className={className} data-value={format(value)}>
      <span className={styles.value}>{format(value)}</span>
      <span ref={shown} aria-hidden="true">{format(0)}</span>
    </span>
  )
}
