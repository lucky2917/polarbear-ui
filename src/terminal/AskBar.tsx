// Ask our AI from the foot of the chart (D-100): an empty bar opens the drawer's suggested questions; a typed one
// shows what it usually costs on its button before it is pressed (D-82), then runs in the drawer's live log.

import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Polar } from '../components/Polar.tsx'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatCreditRange } from '../format.ts'
import styles from './AskBar.module.css'

const MAX_QUESTION = 1000

type Props = { symbol: string; drawerOpen: boolean; onAsk: (question?: string) => void }

export function AskBar({ symbol, drawerOpen, onAsk }: Props) {
  const [text, setText] = useState('')
  const wallet = useValue(billing)
  const typed = text.trim()
  const range = wallet ? formatCreditRange(wallet.costs.ask) : undefined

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
        {typed ? (range ? `Ask · usually ${range}` : 'Ask') : `Ask about ${symbol}`}
      </Button>
    </form>
  )
}
