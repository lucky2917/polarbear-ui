// Every day of the record in one list, newest first; each opens that day's picks and report.

import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../components/Button.tsx'
import screen from '../components/Screen.module.css'
import table from '../components/Table.module.css'
import { formatPercent, formatQty, formatSession, sessionWeekday } from '../format.ts'
import { SortHead } from '../overview/parts.tsx'
import { nextSort, type ResultFilter, type Sort } from '../overview/rows.ts'
import type { DayResult } from './stats.ts'
import styles from './Performance.module.css'

const STEP = 100
const RESULTS: { value: ResultFilter; label: string }[] = [{ value: 'all', label: 'All days' }, { value: 'winning', label: 'Winning days' }, { value: 'losing', label: 'Losing days' }]
type Key = 'session' | 'net'

const dayHref = (session: string) => `/predictions/history?session=${session}`

type Props = {
  days: DayResult[]
  /** The day open beside the list. */
  chosen?: string
  /** Said instead of an empty list. */
  none?: string
  /** More filters before the result's. */
  children?: ReactNode
}

export function Days({ days, chosen, none, children }: Props) {
  const navigate = useNavigate()
  const [result, setResult] = useState<ResultFilter>('all')
  const [sort, setSort] = useState<Sort<Key>>({ key: 'session', direction: 'desc' })
  const [limit, setLimit] = useState(STEP)
  const head = { sort, onSort: (key: Key) => setSort(nextSort(sort, key, [])) }
  const way = sort.direction === 'asc' ? 1 : -1
  const found = days
    .filter((d) => result === 'all' || (result === 'winning' ? d.net > 0 : d.net < 0))
    .sort((a, b) => way * (sort.key === 'net' ? a.net - b.net : a.session.localeCompare(b.session)))
  const widest = Math.max(...days.map((d) => Math.abs(d.net)), 0.01)
  return (
    <>
      <div className={screen.tools}>
        {children}
        <select aria-label="Result" className={screen.select} value={result} onChange={(e) => setResult(e.target.value as ResultFilter)}>
          {RESULTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <span className={screen.count}>{formatQty(found.length)} day{found.length === 1 ? '' : 's'}</span>
        {!children && <Link to="/predictions/history" className={styles.more}>See every past day</Link>}
      </div>
      <div className={screen.body}>
        {found.length === 0 ? <p className={screen.none}>{none ?? (result === 'all' ? 'No days to show.' : `No ${result} days in this period.`)}</p> : (
          <table className={`${table.table} ${screen.table}`} aria-label="Days">
            <thead>
              <tr>
                <SortHead column="session" {...head}>Day</SortHead>
                <th scope="col" aria-hidden="true" />
                <SortHead column="net" num {...head}>Result</SortHead>
              </tr>
            </thead>
            <tbody>
              {found.slice(0, limit).map((d) => (
                <tr key={d.session} aria-selected={chosen === undefined ? undefined : d.session === chosen} onClick={() => navigate(dayHref(d.session))}>
                  <td><Link to={dayHref(d.session)} className={screen.pick} onClick={(e) => e.stopPropagation()}>{formatSession(d.session)}</Link> <span className={styles.weekday}>{sessionWeekday(d.session).slice(0, 3)}</span></td>
                  <td aria-hidden="true" className={styles.bar}><i data-sign={Math.sign(d.net)} style={{ width: `${(Math.abs(d.net) / widest) * 50}%` }} /></td>
                  <td className={`${table.num} ${styles.net}`} data-sign={Math.sign(d.net)}>{formatPercent(d.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {found.length > limit && <Button variant="ghost" onClick={() => setLimit(limit + STEP)}>Show {formatQty(Math.min(STEP, found.length - limit))} more</Button>}
      </div>
    </>
  )
}
