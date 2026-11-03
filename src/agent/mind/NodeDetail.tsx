import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../../components/Button.tsx'
import { Chip } from '../../components/Chip.tsx'
import table from '../../components/Table.module.css'
import { formatPercent, formatPrice, formatQty, formatShare, formatTime, MISSING } from '../../format.ts'
import { EDGE_LISTS } from '../../predictions/describe.ts'
import { sizeLabel } from '../describe.ts'
import type { MindData, MindNode, MindState } from './events.ts'
import type { Box } from './layout.ts'
import { handOff, rupees, rupeesChange, stageName, type Branch, type MindTree } from './tree.ts'
import styles from './AgentMind.module.css'

const STATE_CHIP: Record<MindState, { tone: 'aurora' | 'down' | 'muted'; label: string }> = {
  running: { tone: 'aurora', label: 'Running' },
  done: { tone: 'aurora', label: 'Done' },
  failed: { tone: 'down', label: 'Failed' },
  skipped: { tone: 'muted', label: 'Skipped' },
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const text = (v: unknown) => (typeof v === 'string' ? v : undefined)
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const fields = (v: unknown): MindData => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as MindData) : {})
const show = <T,>(value: T | undefined, format: (v: T) => string) => (value === undefined ? MISSING : format(value))
const price = (r: number) => formatPrice(Math.round(r * 100))
const sideText = (side: unknown) => (side === 'sell' ? 'Sell short' : side === 'buy' ? 'Buy' : MISSING)

function Facts({ items }: { items: [ReactNode, ReactNode, number?][] }) {
  return (
    <dl className={styles.facts}>
      {items.map(([label, value, sign], i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd data-sign={sign}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  )
}

/** The shorts NSE's band and surveillance lists barred this morning, each with its reason. */
function ShortScreen({ data }: { data: Record<string, unknown> }) {
  const barred = data.barred !== null && typeof data.barred === 'object' && !Array.isArray(data.barred) ? Object.entries(data.barred as Record<string, unknown>) : undefined
  if (barred === undefined) return null
  if (barred.length === 0) return <p className={styles.quiet}>NSE's band and surveillance lists cleared every likely laggard to be shorted.</p>
  return (
    <Section title="Shorts left out">
      <ul className={styles.rows}>{barred.map(([symbol, why]) => <li key={symbol}><span>{symbol}</span><span>{String(why)}</span></li>)}</ul>
    </Section>
  )
}

function Symbols({ items }: { items: string[] }) {
  return <ul className={styles.symbols}>{items.map((s) => <li key={s}>{s}</li>)}</ul>
}

function Edge({ data }: { data: MindData }) {
  const dropped = Object.entries(fields(data.gapDropped)).flatMap(([symbol, gap]) => (num(gap) === undefined ? [] : [[symbol, num(gap)!] as const]))
  return (
    <>
      <Facts items={[['Model', text(data.model) ?? MISSING], ['NSE data through', text(data.dataThrough) ?? MISSING], ['Ranked', show(num(data.ranked), formatQty)]]} />
      <Section title={`${EDGE_LISTS.buy.title} (${strings(data.leaders).length})`}><Symbols items={strings(data.leaders)} /></Section>
      <Section title={`${EDGE_LISTS.sell.title} (${strings(data.laggards).length})`}><Symbols items={strings(data.laggards)} /></Section>
      {data.gapDropped !== undefined && (
        <Section title="Dropped by the gap check">
          {dropped.length === 0 ? <p className={styles.quiet}>The gap check dropped no picks.</p> : (
            <ul className={styles.rows}>
              {dropped.map(([symbol, gap]) => (
                <li key={symbol}><span className={styles.symbol}>{symbol}</span><span data-sign={Math.sign(gap)}>pre-open gap {formatPercent(gap * 100)}</span></li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </>
  )
}

function Basket({ data }: { data: MindData }) {
  const orders = Array.isArray(data.orders) ? data.orders.map(fields) : []
  const byReason = new Map<string, string[]>()
  for (const [symbol, reason] of Object.entries(fields(data.leftOut))) {
    const why = text(reason) ?? MISSING
    byReason.set(why, [...(byReason.get(why) ?? []), symbol])
  }
  return (
    <>
      <Facts
        items={[
          ['Capital', show(num(data.capital), rupees)],
          ...(num(data.leverage) !== undefined && num(data.leverage)! > 1
            ? ([['Leverage', `${num(data.leverage)}x`], ['Traded', show(num(data.exposure), rupees)]] as [string, string][])
            : []),
          ['Positions', formatQty(orders.length)],
          ['Left out', formatQty([...byReason.values()].flat().length)],
        ]}
      />
      <Section title="Its orders">
        <div className={table.wrap}>
          <table className={table.table} aria-label="Basket orders">
            <thead><tr><th>Symbol</th><th>Side</th><th className={table.num}>Qty</th><th className={table.num}>Sized at</th></tr></thead>
            <tbody>
              {orders.map((o, i) => (
                <tr key={i}>
                  <td className={styles.symbol}>{text(o.symbol)}</td>
                  <td className={o.side === 'sell' ? table.sell : table.buy}>{sideText(o.side)}</td>
                  <td className={table.num}>{show(num(o.qty), formatQty)}</td>
                  <td className={table.num}>{show(num(o.price), price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      {byReason.size > 0 && (
        <Section title="Left out, and why">
          {[...byReason].map(([reason, symbols]) => (
            <div key={reason} className={styles.reason}>
              <p>{reason} <span className={styles.quiet}>({formatQty(symbols.length)})</span></p>
              <Symbols items={symbols} />
            </div>
          ))}
        </Section>
      )}
    </>
  )
}

function Orders({ orders }: { orders: MindNode[] }) {
  if (orders.length === 0) return <p className={styles.quiet}>No orders placed yet.</p>
  return (
    <div className={table.wrap}>
      <table className={table.table} aria-label="Orders placed">
        <thead>
          <tr><th>Symbol</th><th>Side</th><th className={table.num}>Qty</th><th className={table.num}>Rank</th><th className={table.num}>Chance</th><th>Status</th></tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td className={styles.symbol}>{text(o.data.symbol) ?? o.label}</td>
              <td className={o.data.side === 'sell' ? table.sell : table.buy}>{sideText(o.data.side)}</td>
              <td className={table.num}>{show(num(o.data.qty), formatQty)}</td>
              <td className={table.num}>{show(num(o.data.rank), formatQty)}</td>
              <td className={table.num}>{show(num(o.data.chance), (c) => formatShare(c))}</td>
              <td data-state={o.state} className={styles.orderStatus}>{o.detail ?? STATE_CHIP[o.state].label}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Order({ data }: { data: MindData }) {
  return (
    <Facts
      items={[
        ['Symbol', text(data.symbol) ?? MISSING],
        ['Side', sideText(data.side)],
        ['Qty', show(num(data.qty), formatQty)],
        ['Sized at', show(num(data.price), price)],
        ['Rank', show(num(data.rank), formatQty)],
        [<abbr title="The Morning Edge's calibrated chance to beat the 500 today">Chance</abbr>, show(num(data.chance), (c) => formatShare(c))],
        ['Weight', show(num(data.weight), (w) => formatShare(w))],
        ['Order', text(data.orderId) ?? MISSING],
      ]}
    />
  )
}

function Notes({ notes }: { notes: MindNode[] }) {
  return (
    <ol className={styles.rows}>
      {[...notes].reverse().map((n) => {
        const pnl = num(n.data.dayPnl)
        return (
          <li key={n.id}>
            <time>{formatTime(n.t)}</time>
            <span data-sign={pnl === undefined ? undefined : Math.sign(Math.round(pnl))}>{pnl === undefined ? n.detail : rupeesChange(pnl)}</span>
          </li>
        )
      })}
    </ol>
  )
}

function AgentSteps({ branch }: { branch: Branch }) {
  return (
    <ol className={styles.rows}>
      {branch.steps.map((s) => (
        <li key={s.node.id} data-state={s.node.state}>
          <span>{stageName(s.stage)}</span>
          <span>{handOff(s.node, branch) ?? s.node.detail ?? STATE_CHIP[s.node.state].label}</span>
        </li>
      ))}
    </ol>
  )
}

function Body({ box, tree }: { box: Box; tree: MindTree }) {
  const n = box.node
  const d = n.data
  switch (box.step?.stage ?? n.stage) {
    case 'plan':
      return (
        <>
          <Section title="Inputs">
            <ol className={styles.rows}>{tree.inputs.map((i) => <li key={i.id} data-state={i.state}><span>{stageName(i.stage)}</span><span>{i.detail ?? STATE_CHIP[i.state].label}</span></li>)}</ol>
          </Section>
          <Section title={`Agents (${tree.agents.length})`}>
            <ol className={styles.rows}>{tree.agents.map((b) => <li key={b.node.id} data-state={b.node.state}><span>{b.node.label}</span><span>{b.node.detail ?? STATE_CHIP[b.node.state].label}</span></li>)}</ol>
          </Section>
        </>
      )
    case 'edge':
      return <Edge data={d} />
    case 'prices':
      return <Facts items={[['Picks priced', show(num(d.priced), formatQty)], ['Picks', show(num(d.picks), formatQty)]]} />
    case 'bans':
      return Array.isArray(d.banned) ? (strings(d.banned).length === 0 ? <p className={styles.quiet}>No pick is on today's F&amp;O ban list.</p> : <Section title="Banned picks"><Symbols items={strings(d.banned)} /></Section>) : null
    case 'tradability':
      return <ShortScreen data={d} />
    case 'agent':
      return (
        <>
          <Facts items={[['Budget', show(num(d.capital), rupees)]]} />
          {box.branch && <Section title="Its steps"><AgentSteps branch={box.branch} /></Section>}
        </>
      )
    case 'account':
      return <Facts items={[['Equity', show(num(d.equity), rupees)], ['Account', text(d.accountId) ?? MISSING]]} />
    case 'sizing':
      return <Facts items={[['Equity', show(num(d.equity), rupees)], ['Peak', show(num(d.peak), rupees)], ['Size', show(num(d.size), sizeLabel)]]} />
    case 'checks':
      return Array.isArray(d.problems) ? (strings(d.problems).length === 0 ? <p className={styles.quiet}>No problems found.</p> : <Section title="Problems"><ul className={styles.rows}>{strings(d.problems).map((p) => <li key={p}>{p}</li>)}</ul></Section>) : null
    case 'basket':
      return <Basket data={d} />
    case 'orders':
      return box.branch ? <Orders orders={box.branch.orders} /> : null
    case 'order':
      return <Order data={d} />
    case 'watch':
      return box.step ? <Section title="Watch notes, newest first"><Notes notes={box.step.notes} /></Section> : null
    case 'stop':
      return <Facts items={[['Day P&L then', show(num(d.dayPnl), rupeesChange), Math.sign(num(d.dayPnl) ?? 0)], ['Positions closed', show(num(d.closed), formatQty)]]} />
    case 'close':
      return <Facts items={[['Day P&L', show(num(d.dayPnl), rupeesChange), Math.sign(num(d.dayPnl) ?? 0)], ['Charges', show(num(d.charges), rupees)], ['Fills', show(num(d.fills), formatQty)]]} />
    default:
      return null
  }
}

type Props = { box: Box; tree: MindTree; onClose: () => void; onFocus?: () => void }

/** A node's real data as core wrote it, beside the tree. */
export function NodeDetail({ box, tree, onClose, onFocus }: Props) {
  const n = box.node
  const chip = STATE_CHIP[n.state]
  const panel = useRef<HTMLElement>(null)
  useEffect(() => panel.current?.querySelector('button')?.focus({ preventScroll: true }), [box.id])
  const ms = n.t - n.t0
  const took = n.state === 'running' ? `running since ${formatTime(n.t0)}` : ms > 0 ? `${formatTime(n.t0)}, took ${ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`}` : formatTime(n.t0)
  return (
    <aside ref={panel} className={styles.panel} aria-label={`${stageName(box.step?.stage ?? n.stage)} details`}>
      <header className={styles.panelHead}>
        <div>
          <p className={styles.eyebrow}>{stageName(box.step?.stage ?? n.stage)}</p>
          <h2>{box.step?.stage === 'watch' ? 'Watching its day' : n.label}</h2>
        </div>
        <Button variant="ghost" size={28} aria-label="Close details" onClick={onClose}><X size={16} strokeWidth={1.5} aria-hidden="true" /></Button>
      </header>
      <div className={styles.panelBody}>
        <p className={styles.when}><Chip tone={chip.tone}>{chip.label}</Chip><span>{took}</span></p>
        {n.detail && <p className={styles.said}>{n.detail}</p>}
        <Body box={box} tree={tree} />
        {onFocus && <Button variant="secondary" onClick={onFocus}>Focus this agent</Button>}
      </div>
    </aside>
  )
}
