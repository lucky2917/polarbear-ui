import { useSearchParams } from 'react-router'
import { LinkButton } from '../components/Button.tsx'
import { AuroraBand } from './AuroraBand.tsx'
import googleMark from './google-g.svg'
import styles from './SignIn.module.css'

const ERRORS = new Map([['not_invited', 'PolarBear is invite-only right now.']])

export function SignIn() {
  const [params] = useSearchParams()
  const error = params.get('error')

  return (
    <div className={styles.page}>
      <AuroraBand />
      <div className={styles.column}>
        <header className={styles.header}>
          <h1 className={styles.wordmark}>PolarBear</h1>
          <p className={styles.tagline}>Paper trading for NSE.</p>
        </header>
        <div className={styles.actions}>
          <LinkButton variant="secondary" size={40} href="/v0/auth/google/start">
            <img src={googleMark} alt="" width={16} height={16} />
            Continue with Google
          </LinkButton>
          {error && <p role="alert" className={styles.error}>{ERRORS.get(error) ?? 'Sign-in failed. Try again.'}</p>}
          {import.meta.env.DEV && (
            <LinkButton variant="ghost" size={40} href="/v0/mock/signin">Continue as demo user</LinkButton>
          )}
        </div>
        <p className={styles.note}>PolarBear is a paper trading platform. No real orders are placed.</p>
      </div>
    </div>
  )
}
