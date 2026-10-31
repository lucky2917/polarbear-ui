import { Minus, Plus } from 'lucide-react'
import { useId, useState, type Ref } from 'react'
import styles from './NumberInput.module.css'

type Props = {
  label: string
  /** For prices: paise, stepped by `step` paise and shown as rupees. Otherwise whole units. */
  value: number | undefined
  onChange: (value: number | undefined) => void
  step: number
  paise?: boolean
  min?: number
  placeholder?: string
  inputRef?: Ref<HTMLInputElement>
}

/** UI-SPEC 8: steppers, tick-size stepping, paise-safe (whole paise, never floats). */
export function NumberInput({ label, value, onChange, step, paise = false, min = 0, placeholder, inputRef }: Props) {
  const id = useId()
  // What the user is typing, kept as typed until the field loses focus; "29." must survive.
  const [typing, setTyping] = useState<string>()
  const formatted = value === undefined ? '' : paise ? (value / 100).toFixed(2) : String(value)
  function parse(text: string) {
    setTyping(text)
    if (text.trim() === '') return onChange(undefined)
    const n = Number(text)
    if (!Number.isFinite(n)) return
    onChange(Math.max(min, paise ? Math.round(n * 100) : Math.round(n)))
  }
  function nudge(by: number) {
    setTyping(undefined)
    const base = value ?? 0
    // Prices snap to the tick size; quantities move by one.
    const snapped = Math.round(base / step) * step
    onChange(Math.max(min, snapped + by * step))
  }
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <div className={styles.box}>
        <button type="button" tabIndex={-1} aria-label={`Less ${label}`} className={styles.step} onClick={() => nudge(-1)}>
          <Minus size={14} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          id={id}
          inputMode="decimal"
          className={styles.input}
          value={typing ?? formatted}
          placeholder={placeholder}
          onChange={(e) => parse(e.target.value)}
          onBlur={() => setTyping(undefined)}
        />
        <button type="button" tabIndex={-1} aria-label={`More ${label}`} className={styles.step} onClick={() => nudge(1)}>
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
