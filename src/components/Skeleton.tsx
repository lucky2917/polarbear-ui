import styles from './Skeleton.module.css'

/** UI-SPEC 9.2 loading state: still bars in --surface-3. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className={styles.skeleton} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <span key={i} />)}
    </div>
  )
}
