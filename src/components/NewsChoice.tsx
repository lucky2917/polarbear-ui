// The person's product news choice (engine 6.11), saved as it changes. A save the engine refuses puts the box back as
// it was and says so, so the box never shows a choice the engine does not hold.

import { useState, type ReactNode } from 'react'
import { saveEmailPrefs } from '../data/platform.ts'
import styles from './NewsChoice.module.css'

type Props = {
  /** The choice the engine holds now. */
  news: boolean
  children: ReactNode
  /** Shown as an on and off switch rather than a box to tick. */
  toggle?: boolean
}

export function NewsChoice({ news: held, children, toggle = false }: Props) {
  const [news, setNews] = useState(held)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function choose(next: boolean) {
    setNews(next)
    setSaving(true)
    setFailed(false)
    try {
      setNews((await saveEmailPrefs({ news: next })).news)
    } catch {
      setNews(!next)
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.choice}>
      <label className={styles.label}>
        <input
          type="checkbox"
          role={toggle ? 'switch' : undefined}
          className={toggle ? styles.switch : styles.box}
          checked={news}
          disabled={saving}
          onChange={(e) => void choose(e.target.checked)}
        />
        {children}
      </label>
      {failed && <p className={styles.failed} role="alert">Your email choice could not be saved. Try again.</p>}
    </div>
  )
}
