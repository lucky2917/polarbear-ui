import { useRef, type ReactNode } from 'react'
import { useSeen } from './motion.ts'
import styles from './Reveal.module.css'

type Props = { as?: 'section' | 'div' | 'footer'; className?: string; id?: string; label?: string; children: ReactNode }

/** UI-SPEC 5.6: a hairline draws, then the content resolves, the first time it comes into view. */
export function Reveal({ as: Tag = 'section', className, id, label, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const seen = useSeen(ref, 0.15)
  return (
    <Tag ref={ref as never} id={id} aria-label={label} className={[styles.reveal, className].filter(Boolean).join(' ')} data-seen={seen || undefined}>
      {children}
    </Tag>
  )
}
