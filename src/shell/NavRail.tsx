import { Bot, BrainCircuit, BriefcaseBusiness, ChartCandlestick, FileSearch, FlaskConical, LayoutGrid, ListOrdered, Lock, Microscope, Telescope } from 'lucide-react'
import { NavLink } from 'react-router'
import { Tooltip } from '../components/Tooltip.tsx'
import styles from './NavRail.module.css'

const ITEMS = [
  { to: '/', label: 'Terminal', Icon: ChartCandlestick },
  { to: '/markets', label: 'Markets', Icon: LayoutGrid },
  { to: '/orders', label: 'Orders', Icon: ListOrdered },
  { to: '/portfolio', label: 'Portfolio', Icon: BriefcaseBusiness },
  { to: '/predictions', label: 'Predictions', Icon: Telescope },
  { to: '/models', label: 'Models', Icon: BrainCircuit },
  { to: '/strategies', label: 'Strategies', Icon: FlaskConical },
  { to: '/research', label: 'Research', Icon: Microscope },
  // Closed to the public until it has a verified track record (UI-SPEC 7.13); the nav does not ask who owns it.
  { to: '/agent', label: 'Agent', Icon: Bot, soon: true },
  { to: '/trades', label: 'Trades', Icon: FileSearch },
]

export function NavRail() {
  return (
    <nav aria-label="Main" className={styles.nav}>
      {ITEMS.map(({ to, label, Icon, soon }) => (
        <Tooltip key={to} label={label}>
          <NavLink to={to} end aria-label={soon ? `${label}, coming soon` : label} className={styles.item}>
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
            {soon ? (
              <span className={styles.soon}>
                <Lock size={8} strokeWidth={2.5} aria-hidden="true" />
                Soon
              </span>
            ) : (
              <span className={styles.label}>{label}</span>
            )}
          </NavLink>
        </Tooltip>
      ))}
    </nav>
  )
}
