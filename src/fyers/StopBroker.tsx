import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { Modal } from '../components/Modal.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { LiveBrokerId } from '../data/contract.ts'
import { stopLive } from '../data/platform.ts'
import styles from './Fyers.module.css'

type Props = { broker: LiveBrokerId; name: string; disabled?: boolean; short?: boolean; onDone: () => void }

/** The one way a page stops a broker: asked for, confirmed, and followed by a fresh reading of the day. */
export function StopBroker({ broker, name, disabled = false, short = false, onDone }: Props) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function stop() {
    setBusy(true)
    try {
      await stopLive(broker)
      toast(`Live trading on ${name} is stopped for today.`)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'That did not go through; try again.', 'error')
    } finally {
      setBusy(false)
      setAsking(false)
      onDone()
    }
  }

  return (
    <>
      <Button variant="danger" disabled={busy || disabled} onClick={() => setAsking(true)}>
        {short ? `Stop ${name}` : `Stop ${name} today`}
      </Button>
      <Modal open={asking} title={`Stop ${name} today`} onClose={() => setAsking(false)}>
        <p className={styles.line}>
          Nothing more goes to {name} today and every open position there is closed now. The other broker keeps trading, and paper trading is
          not touched.
        </p>
        <div className={styles.actions}>
          <Button variant="danger" disabled={busy} onClick={() => void stop()}>Stop now</Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>Keep trading</Button>
        </div>
      </Modal>
    </>
  )
}
