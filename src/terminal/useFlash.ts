import { useEffect, useRef, useState } from 'react'

const FLASH_MS = 450
const MIN_GAP_MS = 250

/** UI-SPEC 5.6: `up` or `down` for 450 ms after the value moves, at most once per 250 ms. */
export function useFlash(value: number | undefined): 'up' | 'down' | undefined {
  const [flash, setFlash] = useState<'up' | 'down'>()
  const last = useRef({ value, at: 0 })
  useEffect(() => {
    const before = last.current.value
    if (value === undefined || before === undefined || value === before) {
      last.current.value = value
      return
    }
    last.current.value = value
    const now = performance.now()
    if (now - last.current.at < MIN_GAP_MS) return
    last.current.at = now
    setFlash(value > before ? 'up' : 'down')
    const timer = setTimeout(() => setFlash(undefined), FLASH_MS)
    return () => clearTimeout(timer)
  }, [value])
  return flash
}
