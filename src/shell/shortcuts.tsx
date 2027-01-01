// Global keyboard shortcuts (UI-SPEC 7.8). Screen shortcuts (B, S, 1 to 6, arrows) live with
// their screens. None fire while typing in a field.

import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { Modal } from '../components/Modal.tsx'
import { useValue } from '../data/live.ts'
import { helpOpen, paletteOpen } from './palette.ts'
import styles from './shortcuts.module.css'

const GO: Record<string, string> = { h: '/', t: '/cockpit', m: '/markets', o: '/orders', p: '/portfolio' }
const CHORD_MS = 1_000

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function useGlobalShortcuts(): void {
  const navigate = useNavigate()
  useEffect(() => {
    let chordUntil = 0
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        paletteOpen.set(true)
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const key = event.key.toLowerCase()
      if (Date.now() < chordUntil && GO[key]) {
        chordUntil = 0
        navigate(GO[key])
        return
      }
      if (key === 'g') chordUntil = Date.now() + CHORD_MS
      else if (key === '/') {
        event.preventDefault()
        paletteOpen.set(true)
      } else if (event.key === '?') helpOpen.set(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
}

const KEYS: [string, string][] = [
  ['/ or Ctrl+K', 'Command palette'],
  ['B / S', 'Order ticket on Buy / Sell'],
  ['A', 'Ask PolarBear about the symbol on screen'],
  ['Esc', 'Close; otherwise clear the ticket'],
  ['Up / Down, Enter', 'Move and select in the watchlist'],
  ['1 to 6', 'Chart interval'],
  ['G then H, T, M, O, P', 'Overview, Terminal, Markets, Orders, Portfolio'],
  ['?', 'This help'],
]

export function ShortcutHelp() {
  const open = useValue(helpOpen)
  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={() => helpOpen.set(false)}>
      <dl className={styles.list}>
        {KEYS.map(([keys, action]) => (
          <div key={keys}>
            <dt><kbd>{keys}</kbd></dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}
