// Calm sheets for a short balance (402) and a Pro feature (403 plan_required): what happened, what is left and
// the honest options, never a countdown or guilt (contract sections 9 and 10).

import { Link } from 'react-router'
import { Chip } from '../components/Chip.tsx'
import { Modal } from '../components/Modal.tsx'
import type { Feature } from '../data/contract.ts'
import { useValue } from '../data/live.ts'
import { billing } from '../data/platform.ts'
import { formatQty, formatRupees } from '../format.ts'
import { CLOSED_REASON, FEATURE_LINES } from './PlanTable.tsx'
import styles from './Sheets.module.css'

export type Sheet = { kind: 'credits' } | { kind: 'pro'; feature?: Feature; message: string }

/** The sheet for an engine refusal, or undefined when the refusal is not about credits or the plan. */
export function sheetFor(error: unknown): Sheet | undefined {
  const e = error as { code?: string; message?: string; body?: { feature?: unknown } } | undefined
  if (e?.code === 'payment_required') return { kind: 'credits' }
  if (e?.code === 'plan_required') return { kind: 'pro', feature: e.body?.feature as Feature | undefined, message: e.message ?? '' }
  return undefined
}

function ProOffer() {
  const pro = useValue(billing)?.plans.find((p) => p.id === 'pro_monthly')
  if (!pro) return null
  return (
    <div className={styles.offer}>
      <div className={styles.offerHead}>
        <span className={styles.offerName}>Pro</span>
        <Chip tone="aurora">Best value</Chip>
      </div>
      <p className={styles.offerPrice}>{formatRupees(pro.pricePaise)} a month</p>
      <p className={styles.line}>{formatQty(pro.monthlyCredits)} credits every month, and {pro.features.length} features the free plan does not have.</p>
    </div>
  )
}

export function PlanSheet({ sheet, onClose }: { sheet: Sheet | undefined; onClose: () => void }) {
  const wallet = useValue(billing)
  const open = sheet !== undefined
  const title = sheet?.kind === 'pro' ? sheet.message || 'This is part of Pro.' : 'You are out of credits'
  return (
    <Modal open={open} title={title} onClose={onClose}>
      {sheet?.kind === 'credits' && (
        <div className={styles.sheet}>
          {wallet && <p className={styles.balance}>Your balance: {formatQty(wallet.balance)} credits</p>}
          <ProOffer />
          {wallet?.packs.map((pack) => (
            <p key={pack.id} className={styles.line}>{formatQty(pack.credits)} credits for {formatRupees(pack.pricePaise)}, never expiring.</p>
          ))}
          {wallet && !wallet.paymentsOpen && <p className={styles.note}>{CLOSED_REASON}</p>}
          <Link to="/pricing" className={styles.cta} onClick={onClose}>See plans and packs</Link>
        </div>
      )}
      {sheet?.kind === 'pro' && (
        <div className={styles.sheet}>
          {sheet.feature && FEATURE_LINES[sheet.feature] && <p className={styles.line}>{FEATURE_LINES[sheet.feature]}.</p>}
          <ProOffer />
          {wallet && !wallet.paymentsOpen && <p className={styles.note}>{CLOSED_REASON}</p>}
          <Link to="/pricing" className={styles.cta} onClick={onClose}>See Pro</Link>
        </div>
      )}
    </Modal>
  )
}
