import styles from './Skeleton.module.css'

/** UI-SPEC 9.2 loading state: shimmering bars, still under reduced motion. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className={styles.skeleton} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <span key={i} className={styles.bar} />)}
    </div>
  )
}
