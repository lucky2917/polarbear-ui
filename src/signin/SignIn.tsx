import { Link, useSearchParams } from 'react-router'
import { AuroraField } from '../components/AuroraField.tsx'
import { LinkButton } from '../components/Button.tsx'
import { Polar } from '../components/Polar.tsx'
import { usePageMeta } from '../seo.ts'
import googleMark from './google-g.svg'
import styles from './SignIn.module.css'

const ERRORS = new Map([
  ['not_invited', 'PolarBear is invite-only right now.'],
  ['session_ended', 'Your session ended. Sign in again.'],
  ['too_many_signups', 'Too many new accounts from this network today. Try again tomorrow.'],
])

export function SignIn() {
  const [params] = useSearchParams()
  const error = params.get('error')
  usePageMeta({ title: 'Sign in | PolarBear', description: 'Sign in to PolarBear, paper trading for NSE.', noindex: true })

  return (
    <div className={styles.page}>
      <AuroraField className={styles.field} />
      <div className={styles.column}>
        <header className={styles.header}>
          <Polar state={error ? 'unsure' : 'idle'} size={72} />
          <h1 className={styles.wordmark}>
            <Link to="/">PolarBear</Link>
          </h1>
          <p className={styles.tagline}>Paper trading for NSE.</p>
        </header>
        <div className={styles.actions}>
          <LinkButton variant="primary" size={40} href="/v0/auth/google/start">
            <img src={googleMark} alt="" width={16} height={16} />
            Continue with Google
          </LinkButton>
          {error && <p role="alert" className={styles.error}>{ERRORS.get(error) ?? 'Sign-in failed. Try again.'}</p>}
          {import.meta.env.DEV && (
            <>
              <LinkButton variant="ghost" size={40} href="/v0/auth/dev">Continue as demo user</LinkButton>
              <LinkButton variant="ghost" size={40} href="/v0/auth/dev?user=new">Continue as a new user</LinkButton>
              <LinkButton variant="ghost" size={40} href="/v0/auth/dev?guest=1">Look around as a guest</LinkButton>
            </>
          )}
        </div>
        <p className={styles.note}>PolarBear is a paper trading platform. No real orders are placed.</p>
      </div>
    </div>
  )
}
