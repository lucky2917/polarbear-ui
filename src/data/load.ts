// One REST read behind a panel's loading, error and ready states (UI-SPEC 9.2).

import { useCallback, useEffect, useState } from 'react'

export type Loaded<T> = { data?: T; error?: unknown; retry: () => void }

/**
 * Calls `load` now and, with `refreshMs`, again that long after each answer. A failure drops the
 * data, so old figures never pass for current ones (C-3), and stops refreshing until `retry`.
 * `load` must keep its identity between renders.
 */
export function useLoad<T>(load: () => Promise<T>, refreshMs?: number): Loaded<T> {
  const [result, setResult] = useState<{ data?: T; error?: unknown }>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = () => {
      load().then(
        (data) => {
          if (!live) return
          setResult({ data })
          if (refreshMs) timer = setTimeout(run, refreshMs)
        },
        (error: unknown) => live && setResult({ error }),
      )
    }
    run()
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [load, refreshMs, attempt])

  const retry = useCallback(() => {
    setResult({})
    setAttempt((n) => n + 1)
  }, [])
  return { ...result, retry }
}
