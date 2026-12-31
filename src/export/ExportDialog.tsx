// The download window: whose trades, for which days, in which form. The file is made in the browser from the same
// records the pages show.

import { Download } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/Button.tsx'
import { Modal } from '../components/Modal.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { ApiError } from '../data/api.ts'
import { useIstDay } from '../data/live.ts'
import { formatQty, formatSession } from '../format.ts'
import { istToday } from '../predictions/describe.ts'
import { saveCsv } from './csv.ts'
import { PERIODS, rangeOf, type PeriodId } from './period.ts'
import { buildReport, fileName, type ReportId, type Source } from './tradebook.ts'
import styles from './ExportDialog.module.css'

const REPORTS: { value: ReportId; label: string; line: string }[] = [
  { value: 'trades', label: 'Tradebook', line: 'Every executed trade with its time, price, charges and realised P&L.' },
  { value: 'orders', label: 'Orders and results', line: 'Every order with its rank, probability, status and net P&L.' },
  { value: 'daily', label: 'Daily P&L', line: 'One line a day with its orders and result.' },
]

const offers = (source: Source | undefined, report: ReportId) => source !== undefined && (report === 'trades' ? source.accountId !== undefined : source.journal)

type Props = { open: boolean; onClose: () => void; sources: Source[]; initial?: string }

function Form({ sources, initial, onClose }: Omit<Props, 'open'>) {
  const today = istToday(useIstDay())
  const [id, setId] = useState(sources.some((s) => s.id === initial) ? initial : sources[0]?.id)
  const [wanted, setWanted] = useState<ReportId>('trades')
  const [period, setPeriod] = useState<PeriodId>('month')
  const [custom, setCustom] = useState(() => rangeOf('month', today))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; failed: boolean }>()

  const source = sources.find((s) => s.id === id)
  const reports = REPORTS.filter((r) => offers(source, r.value))
  const report = reports.find((r) => r.value === wanted) ?? reports[0]
  const range = period === 'custom' ? custom : rangeOf(period, today)
  const valid = range.from !== '' && range.to !== '' && range.from <= range.to

  async function download() {
    if (!source || !report) return
    setBusy(true)
    setMessage(undefined)
    try {
      const { csv, rows } = await buildReport(report.value, source, range)
      if (rows === 0) return setMessage({ text: 'There is nothing to download for these days.', failed: false })
      const name = fileName(report.value, source, range)
      saveCsv(name, csv)
      setMessage({ text: `${formatQty(rows)} rows saved as ${name}.`, failed: false })
    } catch (error) {
      setMessage({ text: error instanceof ApiError || !(error instanceof TypeError) ? (error as Error).message : 'Could not reach the engine. Try again.', failed: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        void download()
      }}
    >
      <label className={styles.field}>
        <span>Account</span>
        <select value={id} onChange={(e) => setId(e.target.value)}>
          {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {report && (
        <div className={styles.field}>
          <span>Report</span>
          <Segmented label="Report" options={reports} value={report.value} onChange={setWanted} />
          <p className={styles.line}>{report.line}</p>
        </div>
      )}
      <div className={styles.field}>
        <span>Period</span>
        <Segmented label="Period" options={PERIODS} value={period} onChange={setPeriod} />
        {period === 'custom' ? (
          <div className={styles.dates}>
            <label className={styles.field}><span>From</span><input type="date" value={custom.from} max={custom.to || today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
            <label className={styles.field}><span>To</span><input type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
          </div>
        ) : (
          <p className={styles.line}>{range.from === range.to ? formatSession(range.from) : `${formatSession(range.from)} to ${formatSession(range.to)}`}</p>
        )}
      </div>
      {message && <p className={styles.message} data-failed={message.failed || undefined} role={message.failed ? 'alert' : 'status'}>{message.text}</p>}
      <div className={styles.actions}>
        <Button type="submit" variant="primary" size={40} disabled={busy || !valid || !report}>
          <Download size={16} strokeWidth={1.75} aria-hidden="true" />{busy ? 'Preparing the file' : 'Download CSV'}
        </Button>
        <Button variant="ghost" size={40} onClick={onClose}>Close</Button>
      </div>
      <p className={styles.line}>Opens in Excel and Google Sheets. Times are IST and amounts are in rupees.</p>
    </form>
  )
}

export function ExportDialog({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} title="Download trades" onClose={onClose}>
      <Form {...rest} onClose={onClose} />
    </Modal>
  )
}
