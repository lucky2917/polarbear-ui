import { useEffect, useEffectEvent, useState } from 'react'

export type RequestState<T> = { data?: T; error?: unknown; failed: boolean; retry: () => void }

/**
 * Loads once per `key` and again on `retry`; without a key nothing is loaded. With `refreshMs`
 * it loads again that long after each answer. An answer for an older key is never shown, and a
 * failure drops the data so old figures never pass for current ones (C-3) and stops refreshing
 * until `retry`. `data` and `failed` both unset means loading.
 */
export function useRequest<T>(key: string | undefined, load: () => Promise<T>, refreshMs?: number): RequestState<T> {
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ key: string; data?: T; error?: unknown; failed?: boolean }>()
  const current = key === undefined ? undefined : `${attempt}|${key}`
  const run = useEffectEvent(load)

  useEffect(() => {
    if (current === undefined) return
    let wanted = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const fetchNow = () =>
      run().then(
        (data) => {
          if (!wanted) return
          setAnswer({ key: current, data })
          if (refreshMs) timer = setTimeout(fetchNow, refreshMs)
        },
        (error: unknown) => wanted && setAnswer({ key: current, error, failed: true }),
      )
    void fetchNow()
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [current, refreshMs])

  const fresh = answer?.key === current ? answer : undefined
  return { data: fresh?.data, error: fresh?.error, failed: fresh?.failed ?? false, retry: () => setAttempt((n) => n + 1) }
}
