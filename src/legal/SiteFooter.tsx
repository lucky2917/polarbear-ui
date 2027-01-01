// The policy links every page carries, signed in or out (Razorpay and Google review the live site for them), and
// the footer of the public pages: the landing and the policies.

import { NavLink } from 'react-router'
import { Logo } from '../components/Logo.tsx'
import styles from './SiteFooter.module.css'

const POLICIES = [
  { to: '/terms', name: 'Terms' },
  { to: '/privacy', name: 'Privacy' },
  { to: '/refunds', name: 'Refunds' },
  { to: '/contact', name: 'Contact' },
] as const

// The public guides, linked from every public page so search engines find them and pass them the landing's weight.
export const GUIDES = [
  { to: '/brokerage-calculator', name: 'Brokerage calculator' },
  { to: '/paper-trading', name: 'Paper trading' },
  { to: '/tradebook-analyzer', name: 'Tradebook analyzer' },
  { to: '/backtesting', name: 'Backtesting' },
] as const

// Payment gateways check the live site for the business's legal name and the email it registered with them.
export const OPERATOR = 'Gandreddi Ravi Sankar'
export const OPERATOR_EMAIL = 'arjun.gandreddi2005@gmail.com'

export function Operator() {
  return <>PolarBear is run by {OPERATOR}, a sole proprietor in India. Email: <a href={`mailto:${OPERATOR_EMAIL}`}>{OPERATOR_EMAIL}</a>.</>
}

type Links = readonly { to: string; name: string }[]

export function PolicyLinks({ label, className, links = POLICIES }: { label: string; className?: string; links?: Links }) {
  return (
    <nav aria-label={label} className={className}>
      {links.map((p) => <NavLink key={p.to} to={p.to}>{p.name}</NavLink>)}
    </nav>
  )
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <Logo size={32} />
        <p>AI predictions, not advice. Paper trading only. Investments in the securities market are subject to market risks.</p>
        <p className={styles.fine}>PolarBear never places real orders. Charges are estimates at standard Indian rates, not your broker's contract notes.</p>
        <p className={styles.fine}><Operator /></p>
        <PolicyLinks label="Tools and guides" links={GUIDES} className={styles.links} />
        <PolicyLinks label="Legal" className={styles.links} />
      </div>
    </footer>
  )
}
