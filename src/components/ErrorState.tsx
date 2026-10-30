import { Button } from './Button.tsx'
import styles from './ErrorState.module.css'

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className={styles.error}>
      <p>{message}</p>
      <Button variant="secondary" onClick={onRetry}>Retry</Button>
    </div>
  )
}
