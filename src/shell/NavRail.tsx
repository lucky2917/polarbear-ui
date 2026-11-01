import { Bot, BrainCircuit, BriefcaseBusiness, ChartCandlestick, Ellipsis, FileSearch, FlaskConical, LayoutGrid, ListOrdered, Lock, Microscope, Telescope } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Modal } from '../components/Modal.tsx'
import { Tooltip } from '../components/Tooltip.tsx'
import styles from './NavRail.module.css'

// `primary` items stay in a phone's tab bar; the rest open from More (D-75).
const ITEMS = [
  { to: '/', label: 'Cockpit', Icon: ChartCandlestick, primary: true },
  { to: '/markets', label: 'Markets', Icon: LayoutGrid },
  { to: '/orders', label: 'Orders', Icon: ListOrdered },
  { to: '/portfolio', label: 'Portfolio', Icon: BriefcaseBusiness },
  { to: '/predictions', label: 'Predictions', Icon: Telescope, primary: true },
  { to: '/track-record', label: 'Record', Icon: BrainCircuit },
  { to: '/strategies', label: 'Strategies', Icon: FlaskConical },
  { to: '/research', label: 'Research', Icon: Microscope, primary: true },
  // Closed to the public until it has a verified track record (UI-SPEC 7.13); the nav does not ask who owns it.
  { to: '/agent', label: 'Agent', Icon: Bot, soon: true, primary: true },
  { to: '/trades', label: 'Trades', Icon: FileSearch, primary: true },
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
  const [more, setMore] = useState(false)
  const { pathname } = useLocation()
  const inMore = ITEMS.some((i) => !i.primary && i.to === pathname)
  return (
    <nav ref={nav} aria-label="Main" className={styles.nav}>
      <span ref={marker} className={styles.marker} aria-hidden="true" />
      {ITEMS.map(({ to, label, Icon, soon, primary }) => (
        <Tooltip key={to} label={label}>
          <NavLink to={to} end aria-label={soon ? `${label}, coming soon` : label} className={styles.item} data-secondary={!primary || undefined}>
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
      <button type="button" className={`${styles.item} ${styles.more}`} aria-label="More pages" data-current={inMore || undefined} onClick={() => setMore(true)}>
        <Ellipsis size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className={styles.label}>More</span>
      </button>
      <Modal open={more} title="More pages" onClose={() => setMore(false)}>
        <ul className={styles.sheet}>
          {ITEMS.filter((i) => !i.primary).map(({ to, label, Icon }) => (
            <li key={to}>
              <NavLink to={to} end className={styles.sheetItem} onClick={() => setMore(false)}>
                <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </Modal>
    </nav>
  )
}
