import { CircleHelp } from 'lucide-react'
import { Button } from '../components/Button.tsx'
import { Popover } from '../components/Popover.tsx'
import { helpOpen } from './palette.ts'
import { startTour } from './Tour.tsx'
import styles from './TopBar.module.css'

/** UI-SPEC 6.1: keyboard shortcuts and the tour, from one place. */
export function HelpMenu() {
  function run(action: () => void) {
    document.getElementById('help-menu')?.hidePopover()
    action()
  }
  return (
    <>
      <button type="button" popoverTarget="help-menu" aria-label="Help" className={`${styles.icon} ${styles.help}`} data-tour="help">
        <CircleHelp size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <Popover id="help-menu" label="Help" className={styles.helpMenu}>
        <Button variant="ghost" className={styles.menuItem} onClick={() => run(() => helpOpen.set(true))}>Keyboard shortcuts</Button>
        <Button variant="ghost" className={styles.menuItem} onClick={() => run(() => startTour())}>Show the tour again</Button>
      </Popover>
    </>
  )
}
