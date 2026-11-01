import { useEffect, useState, type RefObject } from 'react'

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** True once the element has come into view, and from then on. */
export function useSeen(ref: RefObject<Element | null>, threshold = 0.25): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      setSeen(true)
    }, { threshold })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, seen, threshold])
  return seen
}
