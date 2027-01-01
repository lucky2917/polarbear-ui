// Beside the lists: what the model said about the chosen stock, its news, and the session's alerts.

import { ArrowRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ProLock } from '../components/ProLock.tsx'
import screen from '../components/Screen.module.css'
import { Segmented } from '../components/Segmented.tsx'
import { Tabs } from '../components/Tabs.tsx'
import type { Alert, EdgeDay } from '../data/contract.ts'
import { formatPercent, formatQty, formatSession, formatShare, MISSING } from '../format.ts'
import { News } from '../overview/SidePanel.tsx'
import panel from '../overview/SidePanel.module.css'
import { AlertList } from './AlertList.tsx'
import { EDGE_LISTS, sectorName } from './describe.ts'
import type { PickRow } from './picks.ts'
import styles from './PickDetail.module.css'

const TABS = [{ value: 'insight', label: 'Insight' }, { value: 'news', label: 'News' }, { value: 'alerts', label: 'Alerts' }] as const
const KINDS = [{ value: 'all', label: 'All' }, { value: 'risk', label: 'Risk' }, { value: 'filing', label: 'Filings' }] as const
const ICON = { size: 15, strokeWidth: 1.75, 'aria-hidden': true } as const
const signed = (move: number | undefined) => (move === undefined ? undefined : Math.sign(move))

function Fact({ label, children, note, sign }: { label: string; children: ReactNode; note?: string; sign?: number }) {
  return <div><dt>{label}</dt><dd data-sign={sign}>{children}</dd>{note && <dd className={panel.note}>{note}</dd>}</div>
}

function Insight({ pick, edge, of, live, past }: { pick?: PickRow; edge: EdgeDay; of: number; live: boolean; past: boolean }) {
  if (!pick) return <p className={panel.empty}>{edge.call ? 'Choose a stock to see what the model said about it.' : 'There are no picks for this session.'}</p>
  const list = EDGE_LISTS[pick.side]
  const how = pick.right === undefined ? '' : ` So far it is ${pick.right ? 'right' : 'wrong'}: the stock is ${formatPercent(Math.abs(pick.against! * 100)).replace('+', '')} ${pick.against! > 0 ? 'above' : 'below'} the market.`
  return (
    <div className={panel.insight}>
      <h2>{pick.symbol}, {list.one} {pick.rank}</h2>
      <p>The model ranked it {formatQty(pick.rank)} of {formatQty(of)} stocks {list.subtitle.replace('today', past ? `on ${formatSession(edge.session)}` : 'today')}.{how}</p>
      <dl className={panel.facts}>
        <Fact label="Chance" note="to beat the market">{formatShare(pick.chance)}</Fact>
        <Fact label="Share of its list" note="of the money">{pick.weight === undefined ? MISSING : formatShare(pick.weight)}</Fact>
        <Fact label="Sector">{sectorName(pick.sector) ?? MISSING}</Fact>
        {live && <Fact label="Since the open" sign={signed(pick.move)}>{pick.move === undefined ? MISSING : formatPercent(pick.move * 100)}</Fact>}
        {live && <Fact label="Against the market" sign={signed(pick.against)}>{pick.against === undefined ? MISSING : formatPercent(pick.against * 100)}</Fact>}
      </dl>
      <nav aria-label="More about this" className={panel.links}>
        <Link to={`/predictions/${encodeURIComponent(pick.symbol)}`}>Full analysis of {pick.symbol}<ArrowRight {...ICON} /></Link>
        {past && <Link to={`/predictions/history?session=${edge.session}`}>See how each pick did<ArrowRight {...ICON} /></Link>}
      </nav>
    </div>
  )
}

function Alerts({ alerts, picks, delayedMinutes }: { alerts: Alert[] | null; picks: ReadonlySet<string>; delayedMinutes?: number }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('all')
  const [mine, setMine] = useState(false)
  if (alerts === null) return <p className={panel.empty}>The alerts could not be read.</p>
  const shown = alerts.filter((a) => (kind === 'all' || a.kind === kind) && (!mine || picks.has(a.symbol)))
  return (
    <>
      <div className={styles.filters}>
        <Segmented label="Alert kind" options={KINDS} value={kind} onChange={setKind} />
        <label><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Picks only</label>
      </div>
      {delayedMinutes !== undefined && <ProLock className={styles.lock} what="Every alert as it happens" detail={`On your plan each alert arrives ${delayedMinutes} minutes late.`} />}
      {shown.length === 0 ? <p className={panel.empty}>{alerts.length === 0 ? 'No alerts for this session.' : 'No alerts match.'}</p> : <AlertList alerts={shown} />}
    </>
  )
}

type Props = { edge: EdgeDay; pick?: PickRow; live: boolean; past: boolean; alerts: Alert[] | null; picks: ReadonlySet<string>; delayedMinutes?: number }

export function PickDetail({ edge, pick, live, past, alerts, picks, delayedMinutes }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('insight')
  const call = edge.call
  const of = !pick || !call ? 0 : pick.side === 'buy' ? call.buy.length + (call.lockedBuy ?? 0) : call.sell.length + (call.lockedSell ?? 0)
  return (
    <aside aria-label="Details" className={panel.side}>
      <div className={screen.panelHead}><Tabs label="Insight, news and alerts" tabs={TABS.map((t) => (t.value === 'alerts' && alerts ? { ...t, count: alerts.length } : t))} value={tab} onChange={setTab} /></div>
      <div className={panel.body}>
        {tab === 'insight' ? <Insight pick={pick} edge={edge} of={of} live={live} past={past} />
          : tab === 'news' ? (pick ? <News symbol={pick.symbol} /> : <p className={panel.empty}>Choose a stock to read its news.</p>)
            : <Alerts alerts={alerts} picks={picks} delayedMinutes={delayedMinutes} />}
      </div>
    </aside>
  )
}
