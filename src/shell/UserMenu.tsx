import { useState } from 'react'
import { useNavigate } from 'react-router'
import { walletOpen } from '../billing/Wallet.tsx'
import { Button } from '../components/Button.tsx'
import { Popover } from '../components/Popover.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { ApiError, request } from '../data/api.ts'
import { applyTheme, currentTheme, type Theme } from '../theme.ts'
import { initials } from './initials.ts'
import styles from './UserMenu.module.css'

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const

export function UserMenu({ name }: { name: string }) {
  const navigate = useNavigate()
  const [theme, setTheme] = useState(currentTheme)
  const [signOutFailed, setSignOutFailed] = useState(false)

  function chooseTheme(next: Theme) {
    applyTheme(next)
    setTheme(next)
  }

  async function signOut() {
    try {
      await request('DELETE', '/v0/auth/session')
    } catch (error) {
      // 401 means the session already ended, which is what signing out wants.
      if (!(error instanceof ApiError && error.status === 401)) {
        setSignOutFailed(true)
        return
      }
    }
    navigate('/signin', { replace: true })
  }

  return (
    <>
      <button type="button" popoverTarget="user-menu" aria-label="User menu" className={styles.avatar}>
        {initials(name)}
      </button>
      <Popover id="user-menu" label="User menu" className={styles.menu}>
        <p className={styles.label}>Theme</p>
        <Segmented label="Theme" options={THEMES} value={theme} onChange={chooseTheme} />
        <div className={styles.footer}>
          <Button
            variant="ghost"
            className={styles.signOut}
            onClick={() => {
              document.getElementById('user-menu')?.hidePopover()
              navigate('/you')
            }}
          >
            Your PolarBear
          </Button>
          <Button
            variant="ghost"
            className={styles.signOut}
            onClick={() => {
              document.getElementById('user-menu')?.hidePopover()
              walletOpen.set(true)
            }}
          >
            Manage plan
          </Button>
          <Button variant="ghost" className={styles.signOut} onClick={() => void signOut()}>Sign out</Button>
          {signOutFailed && <p role="alert" className={styles.error}>Sign out failed. Try again.</p>}
        </div>
      </Popover>
    </>
  )
}
