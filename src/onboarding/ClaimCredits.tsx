// Contract section 10: one free trial per person. While the wallet says `trialPending`, the signup credits wait for
// a phone number verified by a code; one trial per number, ever. An engine without an SMS provider grants them at
// signup, and this step is left out (or steps aside on its 503). The engine's messages show as they are.

import { useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { ApiError } from '../data/api.ts'
import { useNow } from '../data/live.ts'
import { claimPhone, refreshBilling, verifyPhone } from '../data/platform.ts'
import { formatQty } from '../format.ts'
import forms from '../trading/forms.module.css'
import styles from './Onboarding.module.css'

type Props = { credits: number | undefined; onDone: () => void; skippable?: boolean }

export function ClaimCredits({ credits, onDone, skippable = true }: Props) {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const now = useNow()
  const waitS = Math.ceil((resendAt - now) / 1000)

  async function run(action: () => Promise<unknown>, after: () => void) {
    setBusy(true)
    setProblem(undefined)
    try {
      await action()
      after()
    } catch (error) {
      // No SMS provider here: the credits came with the account, so there is nothing to claim.
      if (error instanceof ApiError && error.status === 503) return onDone()
      setProblem(error instanceof ApiError ? error.message : 'Could not reach the engine.')
    } finally {
      setBusy(false)
    }
  }

  const sendCode = () =>
    run(
      () => claimPhone(phone.trim()).then((answer) => setResendAt(Date.now() + answer.resendInSeconds * 1000)),
      () => setSent(true),
    )

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!sent) void sendCode()
    else void run(() => verifyPhone(code.trim()), () => void refreshBilling().then(onDone))
  }

  return (
    <form className={styles.form} onSubmit={submit} aria-labelledby="claim-title">
      <h1 id="claim-title" className={styles.question}>Verify your phone to get {credits ? `${formatQty(credits)} ` : ''}free credits</h1>
      <p className={styles.line}>One free trial per person: we check a phone number once. It is kept only as a code that cannot be read back.</p>
      <label className={forms.field}>
        <span className={forms.label}>Mobile number</span>
        <span className={styles.phone}>
          <span className={styles.prefix}>+91</span>
          <input
            className={forms.input}
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            maxLength={16}
            disabled={sent}
            onChange={(e) => setPhone(e.target.value)}
          />
        </span>
      </label>
      {sent && (
        <label className={forms.field}>
          <span className={forms.label}>The 6-digit code we sent</span>
          <input className={forms.input} inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value)} />
        </label>
      )}
      {problem && <p className={forms.error} role="alert">{problem}</p>}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" size={40} disabled={busy || (!sent ? phone.replace(/\D/g, '').length < 10 : code.trim().length !== 6)}>
          {sent ? 'Verify and claim' : 'Send code'}
        </Button>
        {sent && (
          <Button variant="secondary" size={40} disabled={busy || waitS > 0} onClick={() => void sendCode()}>
            {waitS > 0 ? `Send a new code in ${waitS} s` : 'Send a new code'}
          </Button>
        )}
        {skippable && <Button variant="ghost" size={40} onClick={onDone}>Skip for now</Button>}
      </div>
    </form>
  )
}
