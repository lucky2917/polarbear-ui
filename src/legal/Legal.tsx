// The public policy pages, reachable signed in or out, in the landing's look. Every fact here is the service as the
// engine runs it (ENGINE-SPEC sections 6.2, 6.6, 6.9 and 6.10); the plan prices and credit rules are the one place in
// the UI they are written out rather than read from the engine, because these pages must stand on their own for review.

import type { ReactNode } from 'react'
import { Link, ScrollRestoration } from 'react-router'
import { Polar } from '../components/Polar.tsx'
import { usePageMeta } from '../seo.ts'
import { Operator, PolicyLinks, SiteFooter } from './SiteFooter.tsx'
import styles from './Legal.module.css'

const SUPPORT = 'support@polarbearr.app'
const UPDATED = 'Last updated 8 November 2026'

const Mail = () => <a href={`mailto:${SUPPORT}`}>{SUPPORT}</a>

export type Section = { id: string; title: string; body: ReactNode }

type PageProps = {
  title: string
  lede: string
  /** The page's address, its canonical link. */
  path: string
  /** The title search results show, when it should say more than the heading. */
  searchTitle?: string
  /** The summary search results show, when it should say more than the lede. */
  description?: string
  nav?: ReactNode
  updated?: string
  sections: Section[]
  children?: ReactNode
}

export function PolicyPage({ title, lede, path, searchTitle, description, nav, updated, sections, children }: PageProps) {
  usePageMeta({ title: searchTitle ?? `${title} | PolarBear`, description: description ?? lede, path })
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.wordmark} aria-label="PolarBear home">PolarBear</Link>
        {nav ?? <PolicyLinks label="Policies" className={styles.links} />}
      </header>
      <main>
        <section className={styles.head} aria-labelledby="policy-title">
          <h1 id="policy-title" className={styles.title}>{title}</h1>
          <p className={styles.lede}>{lede}</p>
          {updated && <p className={styles.updated}>{updated}</p>}
          {children}
        </section>
        <div className={styles.body}>
          {sections.length > 2 && (
            <nav aria-label="On this page" className={styles.toc}>
              <p className={styles.tocTitle}>On this page</p>
              <ol>
                {sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}
              </ol>
            </nav>
          )}
          <article className={styles.text}>
            {sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
                <h2 id={`${s.id}-title`}>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </article>
        </div>
      </main>
      <SiteFooter />
      {/* The links here arrive from the foot of long pages, so each policy opens at its top or at its section. */}
      <ScrollRestoration />
    </div>
  )
}

const TERMS: Section[] = [
  {
    id: 'service',
    title: 'What PolarBear is',
    body: (
      <>
        <p>PolarBear, at polarbearr.app, is an online software subscription for learning about and researching Indian markets. It gives you:</p>
        <ul>
          <li><strong>Research Desk</strong>: AI answers to research questions about NSE stocks.</li>
          <li><strong>Morning Edge</strong>: each trading day's lists of stocks our models think are likely to lead or lag the market.</li>
          <li><strong>Live AI trading</strong>: AI agents that trade on paper money, for you to watch.</li>
          <li><strong>Strategy Builder</strong>: write a trading rule and test it on past prices, after charges.</li>
          <li><strong>Trade check</strong>: a reading of your own broker tradebook.</li>
        </ul>
        <p>Everything on PolarBear is paper trading. PolarBear places no real orders, does not handle your money or your securities, and is not a broker.</p>
        <p><Operator /></p>
      </>
    ),
  },
  {
    id: 'advice',
    title: 'Not investment advice',
    body: (
      <>
        <p>PolarBear is for learning and research. Nothing on it is investment advice, or a recommendation to buy, sell or hold any security. Our predictions and answers come from AI models and can be wrong.</p>
        <p>Past results, from a backtest or from paper trading, do not guarantee future results. Investments in the securities market are subject to market risks. Any real trade you make is your own decision.</p>
      </>
    ),
  },
  {
    id: 'data',
    title: 'Prices and data',
    body: <p>Prices and market data on PolarBear come from NSE and other sources and may be delayed. Charges shown on paper trades and backtests are estimates at standard Indian rates, not your broker's contract notes.</p>,
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <>
        <p>You sign in with your Google account; PolarBear has no passwords of its own. Keep your Google account secure, because anything done through your sign-in is treated as done by you.</p>
        <p>The free credits are one trial per person. To claim them, you may be asked to confirm a mobile number with a code.</p>
      </>
    ),
  },
  {
    id: 'credits',
    title: 'Plans and credits',
    body: (
      <>
        <ul>
          <li><strong>Free</strong>: 30 credits, once, when you join.</li>
          <li><strong>Pro</strong>: ₹899 a month, GST included, with 1,000 credits for each paid month. A month's credits end with that month; they do not roll over.</li>
          <li><strong>Credit packs</strong>, on any plan: 60 credits for ₹99, 250 for ₹299 and 600 for ₹599. Pack credits never expire.</li>
        </ul>
        <p>Credits pay for work PolarBear does for you: answering questions, drafting strategies, running backtests, and Trade checks after your first, which is free. Watching the predictions, their history and the AI agents uses no credits.</p>
        <p>An account can use up to 300 credits a day. For every 200 credits you use, 20 bonus credits come back to you, and they last 60 days. If a question fails on our side, or the data cannot answer it, its credits come back automatically.</p>
      </>
    ),
  },
  {
    id: 'payments',
    title: 'Paying, renewing and cancelling',
    body: (
      <>
        <p>Pro renews every month by card or UPI AutoPay through Razorpay, and you get a notice before each charge. You can cancel at any time in the app: Pro stays until the end of the month you have paid for, and you are not charged again. Refunds are covered in our <Link to="/refunds">Refunds and cancellation</Link> policy.</p>
        <p>Payments are taken by Razorpay, our payment provider. PolarBear never sees your full card or UPI details.</p>
      </>
    ),
  },
  {
    id: 'use',
    title: 'Using PolarBear fairly',
    body: <p>Use PolarBear for your own learning and research. Please do not try to break or overload the service, get around its limits, copy it in bulk, or resell what it shows.</p>,
  },
  {
    id: 'promise',
    title: 'What we can and cannot promise',
    body: <p>We work to keep PolarBear accurate and available, but we cannot promise that it always will be. Data can be late or wrong, and AI answers can be mistaken. To the extent the law allows, PolarBear is not responsible for losses from decisions you make using it.</p>,
  },
  {
    id: 'ending',
    title: 'Ending your account',
    body: <p>You can stop using PolarBear at any time, and you can ask us to delete your account by writing to <Mail />. We may suspend an account that misuses the service or breaks these terms.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: <p>We may update these terms as PolarBear changes. When we do, we change the date at the top of this page.</p>,
  },
  {
    id: 'law',
    title: 'Governing law',
    body: <p>These terms are governed by the laws of India.</p>,
  },
  {
    id: 'contact',
    title: 'Contact',
    body: <p>Questions about these terms: <Mail />.</p>,
  },
]

const PRIVACY: Section[] = [
  {
    id: 'keep',
    title: 'What we keep',
    body: (
      <>
        <ul>
          <li>From Google, when you sign in: your name and email address.</li>
          <li>Your answers when you join (what you trade, how much you have traded and what you wanted to see first) and your watchlists.</li>
          <li>What you do on PolarBear: your paper trading accounts and trades, the questions you ask, the strategies you test and your Trade check readings.</li>
          <li>Your credits: every credit you receive and use.</li>
          <li>Payment records from our payment provider: what you paid for, when, and its reference. We never see your full card or UPI details.</li>
          <li>A mobile number, only if you confirm one to claim the free credits. We keep it only as a salted hash, a scrambled form that cannot be turned back into the number, so that each number gets one free trial.</li>
        </ul>
        <p>Your tradebook file is read to build your Trade check report and is not stored. We keep only its reading: the broker, the dates it covers, the number of round trips, the net result and the win rate.</p>
      </>
    ),
  },
  {
    id: 'remember',
    title: 'What PolarBear remembers, and clearing it',
    body: <p>So that answers fit how you trade, PolarBear remembers your last 20 questions, the last 5 rules you backtested and your last 20 Trade check readings. You can see all of it on the You page in the app and clear it there at any time. Your answers from joining and your watchlists stay until you change them.</p>,
  },
  {
    id: 'use',
    title: 'How we use it',
    body: (
      <ul>
        <li>To sign you in and run your account.</li>
        <li>To show you your own trades, questions, tests and readings.</li>
        <li>To fit answers to how you trade.</li>
        <li>To keep your credits and payments right.</li>
        <li>To give each person one free trial.</li>
      </ul>
    ),
  },
  {
    id: 'ai',
    title: 'AI answers',
    body: <p>Research Desk answers and strategy drafts are written with a hosted AI model provider. It gets your question and context that does not identify you: your answers from joining, your watchlist symbols, the rules you tested and the topics of your recent questions. It never gets your name, email address, phone number, balance or holdings.</p>,
  },
  {
    id: 'share',
    title: 'Who else sees it',
    body: (
      <ul>
        <li>Google, to sign you in.</li>
        <li>Razorpay, our payment provider, to take your payments.</li>
        <li>Our SMS provider, to send the code when you confirm a mobile number.</li>
        <li>The hosted AI model provider, as described above.</li>
        <li>Amazon Web Services, which hosts our servers.</li>
      </ul>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    body: <p>PolarBear sets two cookies: one keeps you signed in, for up to 30 days, and one protects your requests against forgery (CSRF). There are no advertising or tracking cookies. Your browser also remembers your theme and your choice of Classic or Cockpit, on your own device only.</p>,
  },
  {
    id: 'where',
    title: 'Where your data is stored',
    body: <p>On servers in Australia (Amazon Web Services, Sydney), for now. If that changes, we will update this page.</p>,
  },
  {
    id: 'delete',
    title: 'Deleting your account',
    body: <p>To have your account and the data that belongs to it deleted, write to <Mail />.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>When we change this policy, we change the date at the top of this page.</p>,
  },
  {
    id: 'contact',
    title: 'Contact',
    body: <p>Questions about your data: <Mail />.</p>,
  },
]

const REFUNDS: Section[] = [
  {
    id: 'cancel',
    title: 'Cancelling Pro',
    body: (
      <>
        <p>Pro renews every month by card or UPI AutoPay through Razorpay, and you get a notice before each charge. You can cancel at any time in the app. Pro stays until the end of the month you have paid for, and you are not charged again after you cancel.</p>
        <p>Cancelling stops the subscription at Razorpay too, so the AutoPay mandate or card subscription ends with it.</p>
      </>
    ),
  },
  {
    id: 'partial',
    title: 'A month already started',
    body: <p>We do not give partial refunds for a month that has already started.</p>,
  },
  {
    id: 'packs',
    title: 'Credit packs',
    body: <p>Credit packs cannot be refunded once bought. Their credits never expire, so they stay in your balance until you use them.</p>,
  },
  {
    id: 'mistakes',
    title: 'Charged twice, or for a payment that failed',
    body: <p>If you were charged twice for the same thing, or charged for a payment that failed, we refund the whole amount to the way you paid, within 5 to 7 working days of our confirmation.</p>,
  },
  {
    id: 'credits',
    title: 'Credits for work that failed',
    body: <p>This is separate from money. If a question fails on our side, or the data cannot answer it, its credits come back to your balance automatically.</p>,
  },
  {
    id: 'ask',
    title: 'Asking for a refund',
    body: <p>Write to <Mail /> with the payment reference from your receipt or UPI app, and tell us what happened.</p>,
  },
]

export function Terms() {
  return <PolicyPage title="Terms of use" path="/terms" updated={UPDATED} lede="The agreement between you and PolarBear when you use polarbearr.app, in plain English. Please read it before you sign in." sections={TERMS} />
}

export function Privacy() {
  return <PolicyPage title="Privacy policy" path="/privacy" updated={UPDATED} lede="What PolarBear keeps about you, why, who else sees it, and how you can clear it or have it deleted." sections={PRIVACY} />
}

export function Refunds() {
  return <PolicyPage title="Refunds and cancellation" path="/refunds" lede="How to cancel Pro, and when your money comes back." sections={REFUNDS} />
}

export function Contact() {
  return (
    <PolicyPage
      title="Contact us"
      path="/contact"
      lede="One address for everything: your account, a payment or refund, your data, or deleting your account."
      sections={[
        {
          id: 'what',
          title: 'What to include',
          body: (
            <>
              <p>For a payment or refund, the payment reference from your receipt or UPI app. For anything about your account, write from the email address you sign in with, so we can find it.</p>
              <p>PolarBear is paper trading for learning and research, so we cannot give investment advice.</p>
            </>
          ),
        },
      ]}
    >
      <div className={styles.contact}>
        <Polar state="idle" size={88} />
        <a href={`mailto:${SUPPORT}`} className={styles.email}>{SUPPORT}</a>
      </div>
    </PolicyPage>
  )
}
