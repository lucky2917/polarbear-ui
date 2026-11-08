// The policy links every page carries, signed in or out (Razorpay and Google review the live site for them), and
// the footer of the public pages: the landing and the policies.

import { NavLink } from 'react-router'
import styles from './SiteFooter.module.css'

const POLICIES = [
  { to: '/terms', name: 'Terms' },
  { to: '/privacy', name: 'Privacy' },
  { to: '/refunds', name: 'Refunds' },
  { to: '/contact', name: 'Contact' },
] as const

// Payment gateways check the live site for the business's legal name and the email it registered with them.
export const OPERATOR = 'Gandreddi Ravi Sankar'
export const OPERATOR_EMAIL = 'arjun.gandreddi2005@gmail.com'

export function Operator() {
  return <>PolarBear is run by {OPERATOR}, a sole proprietor in India. Email: <a href={`mailto:${OPERATOR_EMAIL}`}>{OPERATOR_EMAIL}</a>.</>
}

export function PolicyLinks({ label, className }: { label: string; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      {POLICIES.map((p) => <NavLink key={p.to} to={p.to}>{p.name}</NavLink>)}
    </nav>
  )
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <span className={styles.wordmark}>PolarBear</span>
        <p>AI predictions, not advice. Paper trading only. Investments in the securities market are subject to market risks.</p>
        <p className={styles.fine}>PolarBear never places real orders. Charges are estimates at standard Indian rates, not your broker's contract notes.</p>
        <p className={styles.fine}><Operator /></p>
        <PolicyLinks label="Legal" className={styles.links} />
      </div>
    </footer>
  )
}
