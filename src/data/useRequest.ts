import { useEffect, useEffectEvent, useState } from 'react'

export type RequestState<T> = { data?: T; failed: boolean; retry: () => void }

/**
 * Loads once per `key` and again on `retry`; without a key nothing is loaded. An answer for an
 * older key is never shown, so `data` and `failed` both unset means loading.
 */
export function useRequest<T>(key: string | undefined, load: () => Promise<T>): RequestState<T> {
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ key: string; data?: T; failed?: boolean }>()
  const current = key === undefined ? undefined : `${attempt}|${key}`
  const run = useEffectEvent(load)

  useEffect(() => {
    if (current === undefined) return
    let wanted = true
    run().then(
      (data) => wanted && setAnswer({ key: current, data }),
      () => wanted && setAnswer({ key: current, failed: true }),
    )
    return () => {
      wanted = false
    }
  }, [current])

  const fresh = answer?.key === current ? answer : undefined
  return { data: fresh?.data, failed: fresh?.failed ?? false, retry: () => setAttempt((n) => n + 1) }
}
