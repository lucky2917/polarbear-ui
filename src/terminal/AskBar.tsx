// Ask our AI from the foot of the chart (D-100): an empty bar opens the drawer's suggested questions; a typed one
// runs in the drawer's live log.

import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Polar } from '../components/Polar.tsx'
import styles from './AskBar.module.css'

const MAX_QUESTION = 1000

type Props = { symbol: string; drawerOpen: boolean; onAsk: (question?: string) => void }

export function AskBar({ symbol, drawerOpen, onAsk }: Props) {
  const [text, setText] = useState('')
  const typed = text.trim()

  function submit(event: FormEvent) {
    event.preventDefault()
    onAsk(typed || undefined)
    setText('')
  }

  return (
    <form className={styles.bar} aria-label="Ask our AI" onSubmit={submit}>
      {/* Polar shows once on screen: here, until the drawer's log takes over. */}
      {!drawerOpen && <Polar state={typed ? 'listening' : 'idle'} size={30} className={styles.polar} />}
      <input
        className={styles.input}
        value={text}
        maxLength={MAX_QUESTION}
        aria-label={`Ask our AI about ${symbol}`}
        placeholder={`Ask our AI about ${symbol}. It checks every figure against NSE data.`}
        onChange={(e) => setText(e.target.value)}
      />
      <Button type="submit" variant={typed ? 'primary' : 'secondary'} size={32}>
        {typed ? 'Ask' : `Ask about ${symbol}`}
      </Button>
    </form>
  )
}
