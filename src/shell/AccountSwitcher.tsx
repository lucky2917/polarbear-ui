import { ChevronDown, Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/Button.tsx'
import { Modal } from '../components/Modal.tsx'
import { Popover } from '../components/Popover.tsx'
import { Segmented } from '../components/Segmented.tsx'
import { selectAccount, useSelectedAccount } from '../data/accounts.ts'
import { ApiError } from '../data/api.ts'
import type { Profile } from '../data/contract.ts'
import { accounts, useAll } from '../data/live.ts'
import { fetchProfiles, openAccount } from '../data/trading.ts'
import { formatMoney, formatMoneyChange, formatMoneyCompact } from '../format.ts'
import styles from './AccountSwitcher.module.css'

const MENU_ID = 'account-menu'
const RUPEE = 100
/** UI-SPEC 6.1: starting capital presets. */
const CAPITALS = [1e5, 5e5, 10e5, 50e5, 1e7].map((rupees) => ({ value: String(rupees * RUPEE), label: formatMoneyCompact(rupees * RUPEE) }))

export function AccountSwitcher() {
  const selected = useSelectedAccount()
  const list = useAll(accounts)
  const [creating, setCreating] = useState(false)

  function choose(id: string) {
    selectAccount(id)
    document.getElementById(MENU_ID)?.hidePopover()
  }

  return (
    <>
      <button type="button" popoverTarget={MENU_ID} className={styles.trigger} aria-label="Paper account">
        {selected ? (
          <>
            <span className={styles.name}>{selected.name}</span>
            <span className={styles.capital}>· {formatMoneyCompact(selected.startingCapital)}</span>
          </>
        ) : (
          <span className={styles.name}>No account</span>
        )}
        <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <Popover id={MENU_ID} label="Paper accounts" className={styles.menu}>
        <ul className={styles.list}>
          {list.map((a) => (
            <li key={a.id}>
              <button type="button" className={styles.row} aria-current={a.id === selected?.id} onClick={() => choose(a.id)}>
                <span className={styles.rowName}>{a.name}</span>
                <span className={styles.equity}>{formatMoney(a.equity)}</span>
                <span className={styles.day} data-sign={Math.sign(a.dayPnl)}>{formatMoneyChange(a.dayPnl)} today</span>
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          className={styles.new}
          onClick={() => {
            document.getElementById(MENU_ID)?.hidePopover()
            setCreating(true)
          }}
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          New account
        </Button>
      </Popover>
      <Modal open={creating} title="New paper account" onClose={() => setCreating(false)}>
        <NewAccountForm onDone={() => setCreating(false)} />
      </Modal>
    </>
  )
}

function NewAccountForm({ onDone }: { onDone: () => void }) {
  const [profiles, setProfiles] = useState<Profile[]>()
  const [name, setName] = useState('')
  const [capital, setCapital] = useState(CAPITALS[2].value)
  const [profile, setProfile] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchProfiles()
      .then((page) => {
        setProfiles(page.items)
        setProfile((p) => p || page.items[0]?.id || '')
      })
      .catch(() => setError('Could not load the risk profiles.'))
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      const account = await openAccount({ name: name.trim(), startingCapital: Number(capital), profile })
      selectAccount(account.id)
      onDone()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the account.')
    } finally {
      setBusy(false)
    }
  }

  const chosen = profiles?.find((p) => p.id === profile)
  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)}>
      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input className={styles.input} value={name} maxLength={40} required autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <div className={styles.field}>
        <span className={styles.label}>Starting capital</span>
        <Segmented label="Starting capital" options={CAPITALS} value={capital} onChange={setCapital} />
      </div>
      <div className={styles.field}>
        <span className={styles.label}>Risk profile</span>
        {profiles && (
          <Segmented label="Risk profile" options={profiles.map((p) => ({ value: p.id, label: p.name }))} value={profile} onChange={setProfile} />
        )}
        {chosen && (
          <dl className={styles.limits}>
            {chosen.limits.map((l) => (
              <div key={l.id}>
                <dt>{l.name}</dt>
                <dd>{l.unit === 'percent' ? `${l.limit}%` : l.limit}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <Button type="submit" variant="secondary" size={40} disabled={busy || !profile || name.trim() === ''}>
        Open account
      </Button>
    </form>
  )
}
