// The policy links every page carries, signed in or out (Zoho Payments and Google review the live site for them), and
// the footer of the public pages: the landing and the policies.

import { NavLink } from 'react-router'
import styles from './SiteFooter.module.css'

const POLICIES = [
  { to: '/terms', name: 'Terms' },
  { to: '/privacy', name: 'Privacy' },
  { to: '/refunds', name: 'Refunds' },
  { to: '/contact', name: 'Contact' },
] as const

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
        <PolicyLinks label="Legal" className={styles.links} />
      </div>
    </footer>
  )
}
