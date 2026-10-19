import { useEffect, useState } from 'react'
import { formatTime } from '../format.ts'
import { UserMenu } from './UserMenu.tsx'
import styles from './TopBar.module.css'

function msToNextSecond(): number {
  return 1000 - (Date.now() % 1000)
}

function Clock() {
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    let timer = 0
    const tick = () => {
      setNow(Date.now())
      timer = window.setTimeout(tick, msToNextSecond())
    }
    timer = window.setTimeout(tick, msToNextSecond())
    return () => clearTimeout(timer)
  }, [])

  return <time className={styles.clock}>{formatTime(now)}</time>
}

export function TopBar({ name }: { name: string }) {
  return (
    <header className={styles.bar}>
      <span className={styles.wordmark}>PolarBear</span>
      <span className={styles.paper}>Paper</span>
      <span className={styles.spacer} />
      <Clock />
      <UserMenu name={name} />
    </header>
  )
}
