import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Chip } from '../components/Chip.tsx'
import { formatTime } from '../format.ts'
import { AccountSwitcher } from './AccountSwitcher.tsx'
import { Credits } from './Credits.tsx'
import { HelpMenu } from './HelpMenu.tsx'
import { FeedPill, IndexStrip, SessionPill } from './Indicators.tsx'
import { paletteOpen } from './palette.ts'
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
  // D-58: on the Terminal the cockpit's pulse shows the indices.
  const cockpit = useLocation().pathname === '/'
  return (
    <header className={styles.bar}>
      <span className={styles.wordmark}>PolarBear</span>
      <AccountSwitcher />
      <Chip tone="warn">Paper</Chip>
      {!cockpit && (
        <div className={styles.indices}>
          <IndexStrip />
        </div>
      )}
      <span className={styles.spacer} />
      <button type="button" className={styles.search} aria-label="Search symbols" data-tour="search" onClick={() => paletteOpen.set(true)}>
        <Search size={16} strokeWidth={1.5} aria-hidden="true" />
        <span className={styles.searchText}>Search symbols</span>
        <kbd className={styles.kbd}>/</kbd>
      </button>
      <Credits />
      {!cockpit && <span className={styles.session}><SessionPill /></span>}
      <span className={styles.feed}><FeedPill /></span>
      <span className={styles.feedCompact}><FeedPill compact /></span>
      <Clock />
      <HelpMenu />
      <UserMenu name={name} />
    </header>
  )
}
