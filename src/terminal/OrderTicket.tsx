// UI-SPEC 7.2 order ticket: fields, the engine's preview (charges, margin, risk limits) on every
// change, and submit. Charges, margin and limit results come only from the engine (C-2).

import { Check, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { NumberInput } from '../components/NumberInput.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { toast } from '../components/Toast.tsx'
import { useSelectedAccount } from '../data/accounts.ts'
import { ApiError } from '../data/api.ts'
import type { ChargesQuote, LimitCheck, Order, OrderKind, OrderPreview, OrderRequest, Product, Side, Validity } from '../data/contract.ts'
import { orders, positionKey, positions, useKey, useValue } from '../data/live.ts'
import { fetchCharges } from '../data/platform.ts'
import { stream } from '../data/stream.ts'
import { useSymbolInfo } from '../data/symbols.ts'
import { placeOrder, previewOrder } from '../data/trading.ts'
import { formatMoney, formatPrice, formatQty, MISSING } from '../format.ts'
import styles from './OrderTicket.module.css'

const PREVIEW_DEBOUNCE_MS = 150
const DEFAULT_TICK = 5

const SIDES = [{ value: 'buy', label: 'Buy' }, { value: 'sell', label: 'Sell' }] as const
const PRODUCTS = [{ value: 'intraday', label: 'Intraday' }, { value: 'delivery', label: 'Delivery' }] as const
const KINDS = [{ value: 'market', label: 'Market' }, { value: 'limit', label: 'Limit' }, { value: 'sl', label: 'SL' }, { value: 'sl-m', label: 'SL-M' }] as const
const VALIDITIES = [{ value: 'day', label: 'Day' }, { value: 'ioc', label: 'IOC' }] as const

const CHARGE_NAMES = [
  ['brokerage', 'Brokerage'],
  ['stt', 'STT'],
  ['exchange', 'Exchange fee'],
  ['ipft', 'IPFT'],
  ['gst', 'GST'],
  ['sebi', 'SEBI fee'],
  ['stamp', 'Stamp duty'],
] as const

/** UI-SPEC 7.2a: a risk limit in plain words, its value after this order against what the profile allows. */
export function limitWords({ name, value, limit, unit }: Pick<LimitCheck, 'name' | 'value' | 'limit' | 'unit'>): string {
  return unit === 'percent' ? `${name} ${value.toFixed(1)}% of capital, limit ${limit}%` : `${name} ${formatQty(value)}, limit ${formatQty(limit)}`
}

/** The round trip at the order's price, as the engine prices it (D-60). */
export function roundTripWords(quote: Pick<ChargesQuote, 'charges' | 'breakevenPct'>): string {
  return `A round trip costs ${formatMoney(quote.charges)} in charges; the price must move ${quote.breakevenPct.toFixed(2)}% to break even.`
}

const STEPS = ['Sent', 'Working', 'Filled'] as const

/** UI-SPEC 7.2a: the placed order's status as the engine reports it, each step lit as it arrives. */
function OrderStatus({ id }: { id: string }) {
  const order: Order | undefined = useKey(orders, id)
  const reached = !order ? 1 : order.status === 'filled' ? 3 : 2
  const ended = order?.status === 'rejected' || order?.status === 'cancelled'
  return (
    <div className={styles.status} role="status" aria-label="Order status" data-ended={ended || undefined}>
      <ol className={styles.track}>
        {STEPS.map((step, i) => (
          <li key={step} data-lit={i < reached || undefined} data-live={(i === reached - 1 && reached < 3 && !ended) || undefined}>{step}</li>
        ))}
      </ol>
      <p className={styles.statusLine}>
        {!order
          ? 'Sending your paper order'
          : order.status === 'filled'
            ? `Filled ${formatQty(order.filledQty)} at ${order.avgFillPrice === undefined ? MISSING : `₹${formatPrice(order.avgFillPrice)}`}`
            : order.status === 'rejected'
              ? `Rejected: ${order.reason ?? 'no reason given'}`
              : order.status === 'cancelled'
                ? 'Cancelled'
                : order.status === 'partial'
                  ? `Working, ${formatQty(order.filledQty)} of ${formatQty(order.qty)} filled`
                  : 'Working at the exchange'}
      </p>
    </div>
  )
}

type Props = {
  symbol: string
  side: Side
  onSide: (side: Side) => void
  /** A price chosen in the depth ladder; `n` changes on every click. */
  pickedPrice?: { price: number; n: number }
  /** Changes when B or S is pressed, to focus the quantity. */
  focusN: number
  onPlaced?: () => void
}

export function OrderTicket({ symbol, side, onSide, pickedPrice, focusN, onPlaced }: Props) {
  const account = useSelectedAccount()
  const info = useSymbolInfo(symbol)
  const tick = info?.tickSize ?? DEFAULT_TICK
  const connection = useValue(stream.connection)
  const [product, setProduct] = useState<Product>('intraday')
  const [kind, setKind] = useState<OrderKind>('market')
  const [qty, setQty] = useState<number | undefined>(1)
  const [price, setPrice] = useState<number>()
  const [trigger, setTrigger] = useState<number>()
  const [validity, setValidity] = useState<Validity>('day')
  const [stop, setStop] = useState<number>()
  const [target, setTarget] = useState<number>()
  // The preview answers one exact order; a result for an older form is not shown.
  const [answer, setAnswer] = useState<{ key: string; preview?: OrderPreview; error?: string }>()
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<string>()
  const [roundTrip, setRoundTrip] = useState<{ key: string; quote: ChargesQuote }>()
  const [seenPick, setSeenPick] = useState(pickedPrice)
  const qtyRef = useRef<HTMLInputElement>(null)
  const position = useKey(positions, account ? positionKey({ accountId: account.id, symbol, product }) : undefined)

  function clear() {
    setKind('market')
    setQty(1)
    setPrice(undefined)
    setTrigger(undefined)
    setValidity('day')
    setStop(undefined)
    setTarget(undefined)
  }

  if (pickedPrice !== seenPick) {
    setSeenPick(pickedPrice)
    if (pickedPrice) {
      setPrice(pickedPrice.price)
      setKind((k) => (k === 'market' || k === 'sl-m' ? 'limit' : k))
    }
  }

  useEffect(() => {
    if (focusN > 0) qtyRef.current?.focus()
  }, [focusN])

  const priced = kind === 'limit' || kind === 'sl'
  const triggered = kind === 'sl' || kind === 'sl-m'
  // Stops and targets belong to opening orders: no position yet, or adding to it.
  const held = position?.qty ?? 0
  const opening = held === 0 || (held > 0) === (side === 'buy')
  const ready = account && qty && qty > 0 && (!priced || price) && (!triggered || trigger)
  const order: OrderRequest | undefined = ready
    ? {
        accountId: account.id,
        symbol,
        side,
        product,
        kind,
        qty,
        validity,
        price: priced ? price : undefined,
        trigger: triggered ? trigger : undefined,
        stop: opening ? stop : undefined,
        target: opening ? target : undefined,
      }
    : undefined
  const orderKey = order ? JSON.stringify(order) : ''

  useEffect(() => {
    if (!orderKey) return
    let current = true
    const timer = setTimeout(() => {
      previewOrder(JSON.parse(orderKey) as OrderRequest)
        .then((p) => current && setAnswer({ key: orderKey, preview: p }))
        .catch((e: unknown) => current && setAnswer({ key: orderKey, error: e instanceof ApiError ? e.message : 'Preview unavailable.' }))
    }, PREVIEW_DEBOUNCE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [orderKey])
  const fresh = answer && answer.key === orderKey ? answer : undefined
  const preview = fresh?.preview
  const previewError = fresh?.error

  // The round trip at the preview's price per share: stable between ticks, and the engine's own model.
  const tripKey = preview && qty ? JSON.stringify({ buy: Math.max(1, Math.round(preview.value / qty)), sell: Math.max(1, Math.round(preview.value / qty)), qty, product }) : ''
  useEffect(() => {
    if (!tripKey) return
    let current = true
    fetchCharges(JSON.parse(tripKey))
      .then((quote) => current && setRoundTrip({ key: tripKey, quote }))
      .catch(() => current && setRoundTrip(undefined))
    return () => {
      current = false
    }
  }, [tripKey])
  const trip = roundTrip?.key === tripKey ? roundTrip.quote : undefined

  const blocked = preview?.limits.filter((l) => !l.pass) ?? []
  const disabledReason =
    !account ? 'Open a paper account to trade.'
    : account.catchingUp ? 'This account is settling missed sessions; trading resumes when it is done.'
    : connection === 'down' ? 'The engine is unreachable.'
    : undefined
  const canSubmit = !!order && !!preview && blocked.length === 0 && !busy && !disabledReason

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!order || !canSubmit) return
    setBusy(true)
    try {
      const sent = await placeOrder(order)
      setPlaced(sent.id)
      if (sent.status === 'rejected') toast(`Order ${sent.id} rejected: ${sent.reason ?? 'no reason given'}`, 'error')
      else toast(`Order placed · ${sent.id}`)
      onPlaced?.()
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'The order could not be placed.', 'error')
    } finally {
      setBusy(false)
    }
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      clear()
    }
  }

  const amount = preview ? ` · ${formatMoney(preview.value)}` : ''
  return (
    <form className={styles.ticket} data-side={side} aria-label="Order ticket" onSubmit={(e) => void submit(e)} onKeyDown={onKey}>
      <div className={styles.sides}>
        <Segmented label="Side" options={SIDES} value={side} onChange={onSide} />
      </div>
      <div className={styles.fields}>
        <Segmented label="Product" options={PRODUCTS} value={product} onChange={setProduct} />
        <Segmented label="Order type" options={KINDS} value={kind} onChange={setKind} />
        <div data-tour="ticket-qty">
          <NumberInput label="Quantity" value={qty} onChange={setQty} step={1} min={1} inputRef={qtyRef} />
        </div>
        {priced && <NumberInput label="Price" value={price} onChange={setPrice} step={tick} paise />}
        {triggered && <NumberInput label="Trigger" value={trigger} onChange={setTrigger} step={tick} paise />}
        <Segmented label="Validity" options={VALIDITIES} value={validity} onChange={setValidity} />
        {opening && (
          <div className={styles.pair}>
            <NumberInput label="Stop loss" value={stop} onChange={setStop} step={tick} paise placeholder="Optional" />
            <NumberInput label="Target" value={target} onChange={setTarget} step={tick} paise placeholder="Optional" />
          </div>
        )}
      </div>

      <dl className={styles.preview} aria-label="Order preview">
        <div>
          <dt>Estimated value</dt>
          <dd>{preview ? formatMoney(preview.value) : MISSING}</dd>
        </div>
        <div>
          <dt>
            <details className={styles.charges}>
              <summary>Charges</summary>
              {preview && (
                <dl>
                  {CHARGE_NAMES.map(([key, name]) => (
                    <div key={key}>
                      <dt>{name}</dt>
                      <dd>{formatMoney(preview.charges[key])}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </details>
          </dt>
          <dd>{preview ? formatMoney(preview.charges.total) : MISSING}</dd>
        </div>
        <div>
          <dt>Margin required</dt>
          <dd>{preview ? formatMoney(preview.margin) : MISSING}</dd>
        </div>
        <div>
          <dt>Available cash</dt>
          <dd>{preview ? formatMoney(preview.availableCash) : account ? formatMoney(account.availableMargin) : MISSING}</dd>
        </div>
      </dl>

      {preview && (
        <ul className={styles.limits} aria-label="Risk limits">
          {preview.limits.map((l) => (
            <li key={l.id} data-pass={l.pass}>
              {l.pass ? <Check size={14} aria-label="Pass" /> : <X size={14} aria-label="Blocked" />}
              <span className={styles.limitName}>{limitWords(l)}</span>
              <span className={styles.limitValue}>{l.pass ? 'OK' : 'Blocked'}</span>
            </li>
          ))}
        </ul>
      )}
      {trip && <p className={styles.trip}>{roundTripWords(trip)}</p>}

      <div className={styles.submit}>
        <Button type="submit" variant={side} size={40} disabled={!canSubmit} aria-busy={busy} data-tour="ticket-submit">
          {busy ? 'Placing' : `${side === 'buy' ? 'Buy' : 'Sell'} ${qty ? formatQty(qty) : ''} ${symbol}${amount}`}
        </Button>
        {blocked.map((l) => <p key={l.id} role="alert" className={styles.reason}>{l.reason ?? `${l.name} would be exceeded.`}</p>)}
        {previewError && <p role="alert" className={styles.reason}>{previewError}</p>}
        {disabledReason && <p className={styles.note}>{disabledReason}</p>}
        {placed && <OrderStatus key={placed} id={placed} />}
      </div>
    </form>
  )
}
