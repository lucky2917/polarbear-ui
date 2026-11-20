import {
  Bot,
  BrainCircuit,
  BriefcaseBusiness,
  CalendarDays,
  ChartCandlestick,
  ChartLine,
  Ellipsis,
  FileSearch,
  FlaskConical,
  House,
  LayoutGrid,
  ListOrdered,
  Microscope,
  PlugZap,
  Target,
  Telescope,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Modal } from '../components/Modal.tsx'
import { Tooltip } from '../components/Tooltip.tsx'
import { useValue } from '../data/live.ts'
import { fetchAccess } from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { mode, type Mode } from './mode.ts'
import { ModeSwitch } from './ModeSwitch.tsx'
import styles from './NavRail.module.css'

/** `short` is the label a phone's tab bar has room for. */
type Item = { to: string; label: string; short?: string; Icon: LucideIcon }

const HOME: Item = { to: '/', label: 'Home', Icon: House }
const COCKPIT: Item = { to: '/cockpit', label: 'Cockpit', Icon: ChartCandlestick }
const EDGE: Item = { to: '/predictions', label: 'Morning Edge', short: 'Edge', Icon: Telescope }
const LIVE: Item = { to: '/live-trading', label: 'Senior Trader', short: 'Senior', Icon: Bot }
const HISTORY: Item = { to: '/predictions/history', label: 'History', Icon: CalendarDays }
const RECORD: Item = { to: '/track-record', label: 'Track record', short: 'Record', Icon: BrainCircuit }
const RESEARCH: Item = { to: '/research', label: 'Research Desk', short: 'Research', Icon: Microscope }
const STRATEGIES: Item = { to: '/strategies', label: 'Strategy Builder', short: 'Strategies', Icon: FlaskConical }
const TRADE_CHECK: Item = { to: '/trades', label: 'Trade check', short: 'Trades', Icon: FileSearch }
const MARKETS: Item = { to: '/markets', label: 'Markets', Icon: LayoutGrid }
const ORDERS: Item = { to: '/orders', label: 'Orders', Icon: ListOrdered }
const PORTFOLIO: Item = { to: '/portfolio', label: 'Portfolio', Icon: BriefcaseBusiness }
const DESK: Item = { to: '/desk', label: 'Call desk', short: 'Desk', Icon: Target }
const ANALYTICS: Item = { to: '/analytics', label: 'Analytics', Icon: ChartLine }
const FYERS: Item = { to: '/fyers', label: 'Fyers live', short: 'Fyers', Icon: PlugZap }

/**
 * Every page in both modes, in groups: Classic leads with today's AI and its tools, Cockpit with paper trading. The
 * `tabs` stay in a phone's tab bar; the rest open from More (D-75).
 */
const RAIL: Record<Mode, { groups: Item[][]; tabs: Item[] }> = {
  classic: {
    groups: [[HOME, EDGE, LIVE, HISTORY, RECORD], [RESEARCH, STRATEGIES, TRADE_CHECK], [COCKPIT, MARKETS, ORDERS, PORTFOLIO]],
    tabs: [HOME, EDGE, LIVE, RESEARCH, TRADE_CHECK],
  },
  cockpit: {
    groups: [[COCKPIT, MARKETS, ORDERS, PORTFOLIO], [EDGE, HISTORY, RECORD, LIVE], [RESEARCH, STRATEGIES, TRADE_CHECK]],
    tabs: [COCKPIT, EDGE, LIVE, RESEARCH, TRADE_CHECK],
  },
}

/** UI-SPEC 5.6: one aurora marker that slides to the active item instead of jumping. */
function useMarker(current: Mode) {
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
      m.style.transform = `translate(${a.left - n.left}px, ${a.top - n.top + nav.current!.scrollTop}px)`
      m.style.width = `${a.width}px`
      m.style.height = `${a.height}px`
      // Placed once without motion, so the first paint does not slide in from the corner.
      requestAnimationFrame(() => (m.dataset.ready = ''))
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [pathname, current])
  return { nav, marker }
}

export function NavRail() {
  const current = useValue(mode)
  const { nav, marker } = useMarker(current)
  const [more, setMore] = useState(false)
  const { pathname } = useLocation()
  const access = useRequest('access', fetchAccess).data
  // The owner's pages, for the accounts the engine lets in; nobody else sees their links.
  const owned = [access?.desk && DESK, access?.analytics && ANALYTICS, access?.analytics && FYERS].filter((item): item is Item => Boolean(item))
  const groups = owned.length ? [...RAIL[current].groups, owned] : RAIL[current].groups
  const { tabs } = RAIL[current]
  const rest = groups.flat().filter((item) => !tabs.includes(item))
  return (
    <nav ref={nav} aria-label="Main" className={styles.nav} data-mode={current}>
      <span ref={marker} className={styles.marker} aria-hidden="true" />
      {groups.map((group, i) => (
        <Fragment key={group[0].to}>
          {i > 0 && <span className={styles.rule} aria-hidden="true" />}
          {group.map((item) => (
            <Tooltip key={item.to} label={item.label}>
              <NavLink to={item.to} end aria-label={item.label} className={styles.item} data-secondary={!tabs.includes(item) || undefined}>
                <item.Icon size={20} strokeWidth={1.5} aria-hidden="true" />
                <span className={styles.label}>{item.label}</span>
                <span className={styles.short}>{item.short ?? item.label}</span>
              </NavLink>
            </Tooltip>
          ))}
        </Fragment>
      ))}
      <button type="button" className={`${styles.item} ${styles.more}`} aria-label="More pages" data-current={rest.some((i) => i.to === pathname) || undefined} onClick={() => setMore(true)}>
        <Ellipsis size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className={styles.short}>More</span>
      </button>
      <Modal open={more} title="More pages" onClose={() => setMore(false)}>
        <div className={styles.sheetMode}>
          <ModeSwitch onChosen={() => setMore(false)} />
        </div>
        <ul className={styles.sheet}>
          {rest.map(({ to, label, Icon }) => (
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
