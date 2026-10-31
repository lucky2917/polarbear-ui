import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import styles from './Modal.module.css'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  /** Docks to the right edge at full height: the side panel of UI-SPEC 8. */
  side?: boolean
  children: ReactNode
}

// The native dialog gives focus trapping, Esc and the top layer.
export function Modal({ open, title, onClose, side = false, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className={styles.modal} data-side={side || undefined} aria-label={title} onClose={onClose}>
      <header className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        <button type="button" aria-label="Close" className={styles.close} onClick={onClose}>
          <X size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </header>
      {open && <div className={styles.body}>{children}</div>}
    </dialog>
  )
}
