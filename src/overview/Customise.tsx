import { SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../components/Button.tsx'
import { Popover } from '../components/Popover.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { useValue } from '../data/live.ts'
import { placeUnder } from './parts.tsx'
import { DEFAULTS, prefs, setPrefs, type Panels } from './prefs.ts'
import styles from './Customise.module.css'

const MENU = 'overview-customise'
const LAYOUTS = [{ value: 'table', label: 'Table' }, { value: 'tiles', label: 'Tiles' }] as const
const ROWS = [{ value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }] as const
const CHARTS = [{ value: 'candles', label: 'Candles' }, { value: 'line', label: 'Line' }] as const
const PANELS: { id: keyof Panels; label: string; owner?: true }[] = [
  { id: 'figures', label: 'Key figures' },
  { id: 'chart', label: 'Price chart' },
  { id: 'side', label: 'Insight, news and alerts' },
  { id: 'brokers', label: 'Broker controls', owner: true },
]

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className={styles.row}><span>{label}</span>{children}</div>
}

export function Customise({ owner }: { owner: boolean }) {
  const p = useValue(prefs)
  return (
    <>
      <Button variant="secondary" popoverTarget={MENU} onClick={(e) => placeUnder(e, MENU, 'end')}>
        <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />Customise
      </Button>
      <Popover id={MENU} label="Customise the overview" className={styles.menu}>
        <h2 className={styles.title}>View</h2>
        <Row label="Positions as"><Segmented label="Positions as" options={LAYOUTS} value={p.layout} onChange={(layout) => setPrefs({ layout })} /></Row>
        <Row label="Row size"><Segmented label="Row size" options={ROWS} value={p.rows} onChange={(rows) => setPrefs({ rows })} /></Row>
        <Row label="Chart style"><Segmented label="Chart style" options={CHARTS} value={p.chart} onChange={(chart) => setPrefs({ chart })} /></Row>
        <h2 className={styles.title}>Panels</h2>
        {PANELS.filter((panel) => owner || !panel.owner).map(({ id, label }) => (
          <label key={id} className={styles.toggle}>
            <span>{label}</span>
            <input type="checkbox" role="switch" checked={p.panels[id]} onChange={(e) => setPrefs({ panels: { ...p.panels, [id]: e.target.checked } })} />
          </label>
        ))}
        <div className={styles.foot}>
          <Button variant="ghost" size={28} onClick={() => setPrefs({ ...DEFAULTS, account: undefined })}>Reset to default</Button>
          <span>Saved in this browser</span>
        </div>
      </Popover>
    </>
  )
}
