// UI-SPEC 7.19 Your PolarBear: the person's credits as a month, the plan with its cancel, every change to the
// balance, what PolarBear remembers about them with a way to clear it, and the emails they get. Memory holds only
// non-identifying facts: never a name, phone, balance or holding in rupees.

import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { CreditsGauge } from '../billing/CreditsGauge.tsx'
import { RenewalHalted } from '../billing/usePurchase.tsx'
import { Ledger, PlanControl, planLine, walletOpen } from '../billing/Wallet.tsx'
import { Button } from '../components/Button.tsx'
import { Chip } from '../components/Chip.tsx'
import { ErrorState } from '../components/ErrorState.tsx'
import { Figure, Hero, HeroFigure } from '../components/Hero.tsx'
import { NewsChoice } from '../components/NewsChoice.tsx'
import screen from '../components/Screen.module.css'
import { Skeleton } from '../components/Skeleton.tsx'
import { Tabs } from '../components/Tabs.tsx'
import { toast } from '../components/Toast.tsx'
import { ApiError } from '../data/api.ts'
import type { Billing, Memory, MemoryTradeCheck } from '../data/contract.ts'
import { useValue } from '../data/live.ts'
import {
  billing,
  billingFailed,
  clearHistory,
  fetchAccess,
  fetchEmailPrefs,
  fetchMemory,
  fetchSharedLogin,
  refreshBilling,
  removeSharedLogin,
  saveSharedLogin,
} from '../data/platform.ts'
import { useRequest } from '../data/useRequest.ts'
import { MISSING, formatDate, formatMoneyChange, formatQty, formatSession, formatShare } from '../format.ts'
import { STEPS } from '../onboarding/steps.ts'
import styles from './YourPolarBear.module.css'

/** An onboarding answer in the words the person chose it by. */
function answerWords(field: 'trades' | 'experience' | 'firstWant', value: string | null): string {
  const step = STEPS.find((s) => s.field === field)
  return (step?.choices as { value: string; label: string }[] | undefined)?.find((c) => c.value === value)?.label ?? 'Not said'
}

/** A tab's content: the tab names it, so its heading is for a screen reader only. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2 className={screen.hidden}>{title}</h2>
      {children}
    </section>
  )
}

/** One kind of fact PolarBear remembers, inside the memory panel. */
function Fact({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.fact} aria-label={title}>
      <h3 className={styles.title}>{title}</h3>
      {children}
    </section>
  )
}

/** One remembered Trade review in a line: who, the span, the round trips and what they made after charges. */
function checkLine(c: MemoryTradeCheck): string {
  const parts = [c.broker, `${formatSession(c.from)} to ${formatSession(c.to)}`, `${formatQty(c.roundTrips)} round trips`, `${formatMoneyChange(c.netPnl)} net`, `${formatShare(c.winRate)} won`]
  return parts.filter((part) => part !== null).join(' · ')
}

function Remembered({ memory, onCleared }: { memory: Memory; onCleared: () => void }) {
  const hasHistory = memory.questions.length + memory.strategies.length + memory.tradeChecks.length > 0
  async function clear() {
    try {
      await clearHistory()
      toast('History cleared')
      onCleared()
    } catch {
      toast('The history could not be cleared. Try again.', 'error')
    }
  }
  return (
    <>
      <div className={styles.facts}>
        <Fact title="Your style">
          <dl className={styles.answers}>
            <div><dt>Trades</dt><dd>{answerWords('trades', memory.profile.trades)}</dd></div>
            <div><dt>Experience</dt><dd>{answerWords('experience', memory.profile.experience)}</dd></div>
            <div><dt>Wanted first</dt><dd>{answerWords('firstWant', memory.profile.firstWant)}</dd></div>
          </dl>
        </Fact>
        <Fact title="Your watchlist">
          {memory.watchlist.length === 0 ? <p className={styles.note}>No symbols yet. <Link to="/cockpit">Add them in the cockpit</Link>.</p> : (
            <p className={styles.symbols}>{memory.watchlist.join(', ')}</p>
          )}
        </Fact>
        <Fact title="Rules you tested">
          {memory.strategies.length === 0 ? <p className={styles.note}>No rules yet. The last five you backtest show here.</p> : (
            <ul className={styles.list}>{memory.strategies.map((r) => <li key={r.t}><span className={styles.when}>{formatDate(r.t)}</span>{r.plain}</li>)}</ul>
          )}
        </Fact>
        <Fact title="Recent questions">
          {memory.questions.length === 0 ? <p className={styles.note}>Nothing yet. The topics of your questions show here.</p> : (
            <ul className={styles.list}>
              {memory.questions.map((q) => (
                <li key={`${q.t}|${q.topic}`} title={q.question}><span className={styles.when}>{formatDate(q.t)}</span>{q.topic}</li>
              ))}
            </ul>
          )}
        </Fact>
        <Fact title="Trade reviews">
          {memory.tradeChecks.length === 0 ? <p className={styles.note}>No checks yet. A file is never kept, only its span and result.</p> : (
            <ul className={styles.list}>{memory.tradeChecks.map((c) => <li key={c.t}><span className={styles.when}>{formatDate(c.t)}</span>{checkLine(c)}</li>)}</ul>
          )}
        </Fact>
      </div>
      {hasHistory && (
        <div className={styles.clear}>
          <Button variant="secondary" size={32} onClick={() => void clear()}>Clear history</Button>
          <p className={styles.note}>Clears your recent questions, the rules you tested and your trade checks. Your style and watchlist stay.</p>
        </div>
      )}
    </>
  )
}

/** The balance as a month, the plan with its one-step cancel, and the way to more credits; never a service's cost (D-106). */
function Credits({ wallet }: { wallet: Billing }) {
  return (
    <section className={`${screen.panel} ${styles.credits}`} aria-label="Your credits">
      <h2>Your credits</h2>
      {wallet.trialPending ? (
        <>
          <p className={styles.line}>Your free credits wait for a phone check.</p>
          <Button variant="secondary" onClick={() => walletOpen.set(true)}>Claim your free credits</Button>
        </>
      ) : (
        <CreditsGauge wallet={wallet} />
      )}
      {wallet.nextGrantAt !== null && <p className={styles.note}>+{formatQty(wallet.monthlyGrant)} more on {formatSession(wallet.nextGrantAt)}.</p>}
      <section className={styles.manage} aria-label="Manage plan">
        <h3 className={styles.title}>Manage plan</h3>
        <p className={styles.plan}>
          <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{planName(wallet)}</Chip>
          {planLine(wallet)}
        </p>
        {wallet.plan === 'free' ? <Link to="/pricing" className={styles.more}>See Pro and the credit packs</Link> : <PlanControl wallet={wallet} />}
        <RenewalHalted wallet={wallet} />
      </section>
    </section>
  )
}

function Emails() {
  const prefs = useRequest('email-prefs', fetchEmailPrefs)
  return (
    <Section title="Emails">
      {prefs.data ? (
        <NewsChoice news={prefs.data.news} toggle>Product news</NewsChoice>
      ) : prefs.failed ? (
        <ErrorState message="Could not load your email choices." onRetry={prefs.retry} />
      ) : (
        <Skeleton rows={1} />
      )}
      <p className={styles.line}>New features and products, now and then, only while this is on. Every news email has a link to stop them.</p>
      <p className={styles.note}>Emails about your account always come: the welcome, your receipts, and notices about your plan and credits.</p>
    </Section>
  )
}

/** The owner's ID and password for family, who sign in as this account without its Google login (engine 6.2). */
function SharedLoginBox() {
  const current = useRequest('shared-login', fetchSharedLogin)
  const [id, setId] = useState<string>()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const shownId = id ?? current.data?.id ?? ''

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setRefusal(undefined)
    try {
      await action()
      toast(done)
      setPassword('')
      setId(undefined)
      current.retry()
    } catch (error) {
      setRefusal(error instanceof ApiError && error.status < 500 ? error.message : 'Could not save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    void run(() => saveSharedLogin({ id: shownId, password }), 'Shared login saved. Every other device was signed out.')
  }

  return (
    <Section title="Shared login">
      <p className={styles.line}>
        An ID and password your family can sign in with instead of Google. They get this whole account, the live trading page
        included.
      </p>
      {current.failed ? (
        <ErrorState message="Could not load your shared login." onRetry={current.retry} />
      ) : !current.data ? (
        <Skeleton rows={2} />
      ) : (
        <form className={styles.form} onSubmit={save} aria-label="Set the shared login">
          <p className={styles.line}>{current.data.id ? <>Signing in with the ID <strong>{current.data.id}</strong> is on.</> : 'Off.'}</p>
          <label className={styles.field}>
            ID
            <input
              value={shownId}
              onChange={(e) => setId(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={3}
              maxLength={32}
            />
          </label>
          <label className={styles.field}>
            New password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
          </label>
          {refusal && <p role="alert" className={styles.refusal}>{refusal}</p>}
          <div className={styles.buttons}>
            <Button type="submit" variant="primary" disabled={busy}>{current.data.id ? 'Change password' : 'Turn on'}</Button>
            {current.data.id && (
              <Button variant="secondary" disabled={busy} onClick={() => void run(removeSharedLogin, 'Shared login turned off. Every other device was signed out.')}>
                Turn off
              </Button>
            )}
          </div>
        </form>
      )}
      <p className={styles.note}>
        The ID is 3 to 32 letters, digits, dots, dashes or underscores; the password at least 12 characters. Saving or turning it off
        signs out every other device on this account, so sign in again there.
      </p>
    </Section>
  )
}

const planName = (wallet: Billing) => wallet.plans.find((p) => p.id === wallet.plan)?.name ?? wallet.plan

function MemoryTab() {
  const memory = useRequest('memory', fetchMemory)
  return (
    <Section title="What PolarBear remembers">
      <p className={styles.line}>PolarBear knows your style, your watchlist and your strategies.</p>
      <p className={styles.note}>
        Answers use these facts to fit you, and every figure is still checked against NSE data. Your name, phone, balances and holdings
        are never part of it.
      </p>
      {memory.failed ? (
        <ErrorState message="Could not load what PolarBear remembers." onRetry={memory.retry} />
      ) : memory.data ? (
        <Remembered memory={memory.data} onCleared={memory.retry} />
      ) : (
        <Skeleton rows={6} />
      )}
    </Section>
  )
}

type Tab = 'history' | 'memory' | 'emails' | 'login'

export function YourPolarBear() {
  const wallet = useValue(billing)
  const walletFailed = useValue(billingFailed)
  const admin = useRequest('access', fetchAccess).data?.analytics
  const [tab, setTab] = useState<Tab>('memory')
  const tabs: { value: Tab; label: string }[] = [
    { value: 'memory', label: 'What PolarBear remembers' },
    ...(wallet ? [{ value: 'history' as const, label: 'Credit history' }] : []),
    { value: 'emails', label: 'Emails' },
    ...(admin ? [{ value: 'login' as const, label: 'Shared login' }] : []),
  ]
  return (
    <div className={screen.screen}>
      <Hero
        label="Your PolarBear"
        kicker={wallet && <Chip tone={wallet.plan === 'free' ? 'muted' : 'aurora'}>{planName(wallet)}</Chip>}
        title="Your PolarBear"
        figure={wallet && <HeroFigure value={formatQty(wallet.balance)} words={`credits left. ${planLine(wallet)}.`} />}
        figures={
          wallet && (
            <>
              <Figure label="Credits last until" note="at your pace this week">{wallet.runsOutAt === null ? MISSING : formatSession(wallet.runsOutAt)}</Figure>
              <Figure label="Next credits" note={wallet.nextGrantAt === null ? 'with Pro or a credit pack' : `on ${formatSession(wallet.nextGrantAt)}`}>
                {wallet.nextGrantAt === null ? MISSING : `+${formatQty(wallet.monthlyGrant)}`}
              </Figure>
            </>
          )
        }
        lede="Your credits and plan, what PolarBear remembers about how you trade, and the emails you get."
      />
      <div className={screen.columns} data-input={wallet === null ? undefined : ''}>
        {wallet ? <Credits wallet={wallet} /> : wallet === undefined && (
          <div className={`${screen.panel} ${styles.credits}`}>
            {walletFailed ? <ErrorState message="Could not load your credits." onRetry={() => void refreshBilling()} /> : <Skeleton rows={4} />}
          </div>
        )}
        <div className={screen.panel}>
          <div className={screen.panelHead}><Tabs label="Your PolarBear" tabs={tabs} value={tab} onChange={setTab} /></div>
          <div key={tab} className={screen.scroll} tabIndex={0}>
            {tab === 'history' && wallet ? (
              <div className={styles.ledger}><Ledger key={wallet.history.items.length} first={wallet.history} /></div>
            ) : tab === 'emails' ? <Emails /> : tab === 'login' && admin ? <SharedLoginBox /> : <MemoryTab />}
          </div>
        </div>
      </div>
    </div>
  )
}
