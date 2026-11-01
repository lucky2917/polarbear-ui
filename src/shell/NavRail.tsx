import { Bot, BrainCircuit, BriefcaseBusiness, ChartCandlestick, FileSearch, FlaskConical, LayoutGrid, ListOrdered, Lock, Microscope, Telescope } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Tooltip } from '../components/Tooltip.tsx'
import styles from './NavRail.module.css'

const ITEMS = [
  { to: '/', label: 'Terminal', Icon: ChartCandlestick },
  { to: '/markets', label: 'Markets', Icon: LayoutGrid },
  { to: '/orders', label: 'Orders', Icon: ListOrdered },
  { to: '/portfolio', label: 'Portfolio', Icon: BriefcaseBusiness },
  { to: '/predictions', label: 'Predictions', Icon: Telescope },
  { to: '/track-record', label: 'Record', Icon: BrainCircuit },
  { to: '/strategies', label: 'Strategies', Icon: FlaskConical },
  { to: '/research', label: 'Research', Icon: Microscope },
  // Closed to the public until it has a verified track record (UI-SPEC 7.13); the nav does not ask who owns it.
  { to: '/agent', label: 'Agent', Icon: Bot, soon: true },
  { to: '/trades', label: 'Trades', Icon: FileSearch },
]

/** UI-SPEC 5.6: one aurora marker that slides to the active item instead of jumping. */
function useMarker() {
  const nav = useRef<HTMLElement>(null)
  const marker = useRef<HTMLSpanElement>(null)
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    function place() {
      const m = marker.current!
      const active = nav.current!.querySelector('[aria-current="page"]')
      m.hidden = !active
      if (!active) return
      const a = active.getBoundingClientRect()
      const n = nav.current!.getBoundingClientRect()
      m.style.transform = `translate(${a.left - n.left}px, ${a.top - n.top}px)`
      m.style.width = `${a.width}px`
      m.style.height = `${a.height}px`
      // Placed once without motion, so the first paint does not slide in from the corner.
      requestAnimationFrame(() => (m.dataset.ready = ''))
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [pathname])
  return { nav, marker }
}

export function NavRail() {
  const { nav, marker } = useMarker()
  return (
    <nav ref={nav} aria-label="Main" className={styles.nav}>
      <span ref={marker} className={styles.marker} aria-hidden="true" />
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
