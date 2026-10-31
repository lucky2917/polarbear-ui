import { useSyncExternalStore } from 'react'
import { ValueStore } from '../data/store.ts'
import styles from './Toast.module.css'

type Toast = { id: number; text: string; tone: 'ok' | 'error' }

const toasts = new ValueStore<Toast[]>([])
const SHOW_MS = 4_000
const MAX_STACKED = 3
let next = 1

/** UI-SPEC 8: bottom right, 4 s, at most 3 stacked. */
export function toast(text: string, tone: Toast['tone'] = 'ok'): void {
  const id = next++
  toasts.set([...toasts.get(), { id, text, tone }].slice(-MAX_STACKED))
  setTimeout(() => toasts.set(toasts.get().filter((t) => t.id !== id)), SHOW_MS)
}

export function Toasts() {
  const list = useSyncExternalStore(toasts.subscribe, toasts.get)
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {list.map((t) => (
        <p key={t.id} className={`${styles.toast} ${styles[t.tone]}`}>{t.text}</p>
      ))}
    </div>
  )
}
