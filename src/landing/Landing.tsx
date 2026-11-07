// UI-SPEC 7.16: the public page for a visitor without a session. Every number on it is a fixed fact of the
// product or comes from the engine's public routes; nothing claims returns, and no prediction says Buy or Sell.

import { CalendarX2, ReceiptIndianRupee, ScanSearch } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { PlanTable } from '../billing/PlanTable.tsx'
import { AuroraField } from '../components/AuroraField.tsx'
import { LinkButton } from '../components/Button.tsx'
import { CountUp } from '../components/CountUp.tsx'
import { Polar, type PolarState } from '../components/Polar.tsx'
import { Reveal } from '../components/Reveal.tsx'
import { fetchCharges, fetchPublicPlans } from '../data/platform.ts'
import type { PublicPlans } from '../data/contract.ts'
import { useRequest, type RequestState } from '../data/useRequest.ts'
import { formatMoney, formatMoneyChange, formatQty, formatRupees } from '../format.ts'
import { breakevenText, Calculator } from './Calculator.tsx'
import { Scenes } from './Scenes.tsx'
import styles from './Landing.module.css'

const LISTEN_MS = 1200
const NOD_MS = 900
// One ₹50,000 intraday round trip, sold at the price it was bought: the engine prices what it costs.
const REFERENCE = { buy: 50_000_00, sell: 50_000_00, qty: 1, product: 'intraday' } as const
const wholeRupees = (paise: number) => `₹${formatQty(Math.round(paise / 100))}`

const FAQ: [string, string][] = [
  ['Does PolarBear place real orders?', 'No. Every order is paper money on a simulated venue. Nothing here can place a real order.'],
  ['What happens to my tradebook?', 'Your file is read in memory to build your report, and it is not stored.'],
  ['Is this investment advice?', 'No. Predictions and answers come from AI models and can be wrong. Every trading decision is yours.'],
  ['Where do the numbers come from?', 'Charges use NSE and SEBI rates. Prices and answers come from NSE data. Anything we cannot check against the data, we do not show.'],
  ['Do you show past returns?', 'No. We do not advertise returns. Inside the app, each tool shows how it has done, losing days included.'],
  ['How do credits work?', 'Free starts you with credits to try, and Pro adds more every month. Asking the Research Desk, writing strategies, backtests and Trade checks use credits; watching predictions, history and the agents never does. Your balance is always on screen, and if something fails on our side, the credits come back.'],
  ['Can I cancel Pro?', 'Yes, in one step from Manage plan, with no questions asked. Payments open soon; until then everything runs on free credits.'],
]

/** Polar listens while the calculator is edited and nods when the engine's answer to an edit lands. */
function useHeroPolar() {
  const [state, setState] = useState<PolarState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const edited = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  function hold(next: PolarState, ms: number) {
    clearTimeout(timer.current)
    setState(next)
    timer.current = setTimeout(() => setState('idle'), ms)
  }
  return {
    state,
    onEditing: () => {
      edited.current = true
      hold('listening', LISTEN_MS)
    },
    onAnswer: () => edited.current && hold('found', NOD_MS),
  }
}

function Nav() {
  return (
    <header className={styles.nav}>
      <Link to="/" className={styles.wordmark} aria-label="PolarBear home">PolarBear</Link>
      <nav aria-label="Sections" className={styles.links}>
        <a href="#products">Products</a>
        <a href="#pricing">Pricing</a>
        <a href="#questions">Questions</a>
      </nav>
      <Link to="/signin" className={styles.signIn}>Sign in</Link>
    </header>
  )
}

function Hero() {
  const polar = useHeroPolar()
  return (
    <section className={styles.hero} aria-labelledby="thesis">
      <AuroraField interactive className={styles.field} />
      <div className={styles.heroInner}>
        <div className={styles.thesis}>
          <h1 id="thesis" className={styles.headline}>Your trade pays six charges before it pays you.</h1>
          <p className={styles.lede}>
            Every charge counted. Every answer checked against NSE data. Every backtest blind to the future. All on paper money, so
            learning costs you nothing.
          </p>
          <div className={styles.cta}>
            <LinkButton variant="primary" size={48} href="/signin">Check my trades free</LinkButton>
            <span className={styles.fine}>No real orders. No card needed.</span>
          </div>
        </div>
        <div className={styles.proof}>
          <Polar state={polar.state} size={104} followPointer className={styles.polar} label="Polar, PolarBear's AI" />
          <Calculator onEditing={polar.onEditing} onAnswer={polar.onAnswer} />
        </div>
      </div>
    </section>
  )
}

const INSTRUMENTS = [
  { Icon: ReceiptIndianRupee, title: 'Every charge counted', line: 'Six lines on every trade, at NSE and SEBI rates.' },
  { Icon: ScanSearch, title: 'Answers checked against NSE data', line: 'A figure the data cannot back is never shown.' },
  { Icon: CalendarX2, title: 'Backtests that refuse to see the future', line: "An idea that needs tomorrow's price is refused." },
]

function Instruments() {
  return (
    <Reveal className={styles.instruments} label="What PolarBear promises">
      <ul className={styles.instrumentList}>
        {INSTRUMENTS.map(({ Icon, title, line }) => (
          <li key={title} className={styles.instrument}>
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" className={styles.instrumentIcon} />
            <p className={styles.instrumentTitle}>{title}</p>
            <p className={styles.instrumentLine}>{line}</p>
          </li>
        ))}
      </ul>
    </Reveal>
  )
}

function TheNumber() {
  const reference = useRequest('charges-reference', () => fetchCharges(REFERENCE))
  const quote = reference.data
  if (!quote) return null
  return (
    <Reveal className={styles.number} label="What one trade costs">
      <div className={styles.numberInner}>
        <p className={styles.numberLead}>One {wholeRupees(quote.buyValue)} intraday trade costs</p>
        <p className={styles.readout}><CountUp value={quote.charges} format={wholeRupees} /></p>
        <p className={styles.numberLead}>before it earns a rupee.</p>
        <p className={styles.numberText}>
          The price has to move {breakevenText(quote.breakevenPct)} just to break even. Most traders never see this number. PolarBear
          puts it on every trade.
        </p>
        <LinkButton variant="primary" size={48} href="/signin">Check my trades free</LinkButton>
      </div>
      <ol className={styles.receipt} aria-label="Where the charges go">
        {quote.lines.map((line, i) => (
          <li key={line.id} style={{ '--i': i } as CSSProperties}>
            <span>{line.label}</span>
            <span className={styles.receiptAmount}>{formatMoney(line.amount)}</span>
          </li>
        ))}
        <li className={styles.receiptTotal} style={{ '--i': quote.lines.length } as CSSProperties}>
          <span>On a trade that made nothing</span>
          <span className={styles.receiptAmount}>{formatMoneyChange(quote.net)}</span>
        </li>
      </ol>
    </Reveal>
  )
}

function Pricing({ plans }: { plans: RequestState<PublicPlans> }) {
  const free = plans.data?.plans.find((p) => p.id === 'free')
  return (
    <Reveal id="pricing" className={styles.section} label="Pricing">
      <div className={styles.sectionInner}>
        <header className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>Start free. Pay only for the heavy lifting.</h2>
          <p className={styles.sectionText}>
            Credits pay for the work that takes real computing: research answers, drafted strategies and backtests. If something fails on
            our side, the credits come back.
          </p>
        </header>
        {plans.data ? (
          <PlanTable
            plans={plans.data.plans}
            packs={plans.data.packs}
            paymentsOpen={plans.data.plans.find((p) => p.id === 'pro_monthly')?.available ?? false}
            freeAction={
              <LinkButton variant="primary" size={40} href="/signin">
                {free?.signupCredits ? `Start free with ${formatQty(free.signupCredits)} credits` : `Start free at ${formatRupees(0)}`}
              </LinkButton>
            }
          />
        ) : plans.failed ? (
          <p className={styles.sectionText}>Plans are being updated. Check back shortly.</p>
        ) : (
          <div className={styles.planSkeleton} role="status" aria-label="Loading the plans" />
        )}
      </div>
    </Reveal>
  )
}

function Questions() {
  return (
    <Reveal id="questions" className={styles.section} label="Straight answers">
      <div className={`${styles.sectionInner} ${styles.faq}`}>
        <h2 className={styles.sectionTitle}>Straight answers</h2>
        <div className={styles.answers}>
          {FAQ.map(([q, a]) => (
            <details key={q} className={styles.question}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </Reveal>
  )
}

export default function Landing() {
  const plans = useRequest('public-plans', fetchPublicPlans)
  return (
    <div className={styles.page}>
      <Nav />
      <main>
        <Hero />
        <Instruments />
        <TheNumber />
        <section id="products" className={`${styles.section} ${styles.products}`} aria-labelledby="products-title">
          <div className={styles.sectionInner}>
            <header className={styles.sectionHead}>
              <h2 id="products-title" className={styles.sectionTitle}>Every tool tells you what it checked.</h2>
              <p className={styles.sectionText}>Five instruments, one rule: show the truth, even when it is not what you hoped.</p>
            </header>
            <Scenes />
          </div>
        </section>
        <Pricing plans={plans} />
        <Questions />
      </main>
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span className={styles.wordmark}>PolarBear</span>
          <p>AI predictions, not advice. Paper trading only. Investments in the securities market are subject to market risks.</p>
          <p className={styles.fineFooter}>PolarBear never places real orders. Charges are estimates at standard Indian rates, not your broker's contract notes.</p>
        </div>
      </footer>
    </div>
  )
}
