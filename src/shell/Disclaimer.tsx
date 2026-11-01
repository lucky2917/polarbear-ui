import { useId, useState, type KeyboardEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { ApiError } from '../data/api.ts'
import type { Disclaimer } from '../data/contract.ts'
import { acceptDisclaimer } from '../data/trading.ts'
import forms from '../trading/forms.module.css'
import styles from './Disclaimer.module.css'

type Props = {
  disclaimer: Disclaimer
  /** The engine refused the wording shown before this one. */
  changed: boolean
  onAccepted: () => void
  /** The engine has newer wording (409), so it must be fetched and read again. */
  onChanged: () => void
}

// The board is all that is rendered and its button is its one control, so Tab has nowhere else to go.
function keepFocus(event: KeyboardEvent) {
  if (event.key === 'Tab') event.preventDefault()
}

/** UI-SPEC 7.15: the day's disclaimer, before any page, until the person accepts it. */
export function DisclaimerBoard({ disclaimer, changed, onAccepted, onChanged }: Props) {
  const titleId = useId()
  const bodyId = useId()
  const [problem, setProblem] = useState<string>()

  async function accept() {
    setProblem(undefined)
    try {
      await acceptDisclaimer({ version: disclaimer.version })
      onAccepted()
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) return onChanged()
      setProblem(error instanceof ApiError ? 'The engine could not answer. Try again.' : 'Could not reach the engine.')
    }
  }

  return (
    <div className={styles.board}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} className={styles.panel} onKeyDown={keepFocus}>
        <h1 id={titleId} className={styles.title}>{disclaimer.title}</h1>
        <div id={bodyId} className={styles.body}>
          {changed && <p className={styles.changed}>The wording changed while you were reading. Please read it again.</p>}
          <ul className={styles.points}>
            {disclaimer.points.map((point, i) => <li key={i}>{point}</li>)}
          </ul>
          <p className={styles.accept}>{disclaimer.accept}</p>
        </div>
        <Button variant="secondary" size={40} autoFocus onClick={() => void accept()}>I accept</Button>
        {problem !== undefined && <p role="alert" className={forms.error}>{problem}</p>}
      </div>
    </div>
  )
}
