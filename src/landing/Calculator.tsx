// UI-SPEC 7.16: the hero's proof. The engine prices the round trip with its own charges model; the UI holds no rate.

import { useEffect, useEffectEvent, useState, type CSSProperties } from 'react'
import { CountUp } from '../components/CountUp.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { ApiError } from '../data/api.ts'
import type { ChargesQuote } from '../data/contract.ts'
import { fetchCharges, type ChargesQuery } from '../data/platform.ts'
import { formatMoney, formatMoneyChange } from '../format.ts'
import styles from './Calculator.module.css'

const DEBOUNCE_MS = 250
const RUPEE = 100
const PRODUCTS = [{ value: 'intraday', label: 'Intraday' }, { value: 'delivery', label: 'Delivery' }] as const
// A ₹50,000 intraday trade that made ₹200 before charges; the section below shows the flat one.
export const OPENING: ChargesQuery = { buy: 500 * RUPEE, sell: 502 * RUPEE, qty: 100, product: 'intraday' }

export const breakevenText = (pct: number) => `${pct.toFixed(2)}%`

type Props = {
  /** The person changed a field. */
  onEditing: () => void
  /** A new answer from the engine is on screen. */
  onAnswer: () => void
}

export function Calculator({ onEditing, onAnswer }: Props) {
  const [buy, setBuy] = useState<number | undefined>(OPENING.buy)
  const [sell, setSell] = useState<number | undefined>(OPENING.sell)
  const [qty, setQty] = useState<number | undefined>(OPENING.qty)
  const [product, setProduct] = useState(OPENING.product)
  const [quote, setQuote] = useState<ChargesQuote>()
  const [problem, setProblem] = useState<string>()
  const [asked, setAsked] = useState(false)

  const answered = useEffectEvent(onAnswer)
  const query = buy && sell && qty ? { buy, sell, qty, product } : undefined
  const key = query && JSON.stringify(query)

  useEffect(() => {
    if (!key) return
    let wanted = true
    const timer = setTimeout(() => {
      fetchCharges(JSON.parse(key)).then(
        (answer) => {
          if (!wanted) return
          setQuote(answer)
          setProblem(undefined)
          answered()
        },
        (error: unknown) => {
          if (!wanted) return
          setQuote(undefined)
          setProblem(error instanceof ApiError ? error.message : 'Could not reach the engine.')
        },
      )
    }, asked ? DEBOUNCE_MS : 0)
    return () => {
      wanted = false
      clearTimeout(timer)
    }
  }, [key, asked])

  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value)
      setAsked(true)
      onEditing()
    }
  }

  return (
    <section className={styles.calculator} aria-labelledby="calculator-title">
      <h2 id="calculator-title" className={styles.title}>What did your last trade really cost?</h2>
      <div className={styles.fields}>
        <NumberInput label="Bought at (₹)" value={buy} onChange={edit(setBuy)} step={RUPEE} paise min={1} />
        <NumberInput label="Sold at (₹)" value={sell} onChange={edit(setSell)} step={RUPEE} paise min={1} />
        <NumberInput label="Quantity" value={qty} onChange={edit(setQty)} step={1} min={1} />
        <div className={styles.product}>
          <span className={styles.label}>Product</span>
          <Segmented label="Product" options={PRODUCTS} value={product} onChange={edit(setProduct)} />
        </div>
      </div>
      {problem !== undefined ? (
        <p role="alert" className={styles.problem}>{problem}</p>
      ) : !query ? (
        <p className={styles.hint}>Enter both prices and a quantity.</p>
      ) : quote ? (
        <Readout quote={quote} />
      ) : (
        <div className={styles.waiting} role="status" aria-label="Pricing the trade" />
      )}
    </section>
  )
}

function Readout({ quote }: { quote: ChargesQuote }) {
  return (
    <div className={styles.readout} aria-live="polite">
      <ul className={styles.lines} aria-label="Charges by line">
        {quote.lines.map((line) => (
          <li key={line.id} className={styles.line}>
            <span>{line.label}</span>
            <span className={styles.amount}>{formatMoney(line.amount)}</span>
            <span className={styles.bar} style={{ '--share': quote.charges ? line.amount / quote.charges : 0 } as CSSProperties} />
          </li>
        ))}
      </ul>
      <dl className={styles.totals}>
        <div>
          <dt>Charges</dt>
          <dd className={styles.total}><CountUp value={quote.charges} format={formatMoney} /></dd>
        </div>
        <div>
          <dt>You keep</dt>
          <dd className={styles.net} data-sign={Math.sign(quote.net)}>{formatMoneyChange(quote.net)}</dd>
        </div>
      </dl>
      <p className={styles.breakeven}>
        The price must move <strong>{breakevenText(quote.breakevenPct)}</strong> just to cover charges.
      </p>
      <p className={styles.caption}>Priced by our engine at NSE and SEBI rates, the way it charges every paper trade.</p>
    </div>
  )
}
