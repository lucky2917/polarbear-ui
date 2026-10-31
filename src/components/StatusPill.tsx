import type { OrderStatus } from '../data/contract.ts'
import styles from './StatusPill.module.css'

const LABEL: Record<OrderStatus, string> = {
  working: 'Working',
  partial: 'Partially filled',
  filled: 'Filled',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
}

/** UI-SPEC 7.2: a rejected order shows the engine's reason on hover. */
export function StatusPill({ status, reason }: { status: OrderStatus; reason?: string }) {
  return (
    <span className={styles.pill} data-status={status} title={status === 'rejected' ? reason : undefined}>
      {LABEL[status]}
    </span>
  )
}
