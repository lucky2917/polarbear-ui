// Public guides, one search intent each, in the policies' look and outside the app's shell like them. Every fact is the
// product as the engine runs it; no page claims returns or holds a rate, and the calculator is priced by the engine.

import { Link } from 'react-router'
import { LinkButton } from '../components/Button.tsx'
import { Calculator } from '../landing/Calculator.tsx'
import { PolicyPage } from '../legal/Legal.tsx'
import { GUIDES, PolicyLinks } from '../legal/SiteFooter.tsx'
import styles from './Guides.module.css'

const nav = <PolicyLinks label="Guides" links={GUIDES} className={styles.links} />
const ignore = () => {}

function Start({ label }: { label: string }) {
  return (
    <div className={styles.cta}>
      <LinkButton variant="primary" size={48} href="/signin">{label}</LinkButton>
      <span className={styles.fine}>No real orders. No card needed.</span>
    </div>
  )
}

export function BrokerageCalculator() {
  return (
    <PolicyPage
      path="/brokerage-calculator"
      title="Brokerage calculator for NSE"
      searchTitle="NSE Brokerage Calculator: Charges and Breakeven | PolarBear"
      description="Free brokerage calculator for NSE intraday and delivery trades: brokerage, STT, NSE transaction charge, SEBI fee, stamp duty and GST, and your breakeven move."
      lede="Enter a buy price, a sell price and a quantity. See all six charges on the round trip, what you keep, and how far the price has to move just to break even."
      nav={nav}
      sections={[
        {
          id: 'charges',
          title: 'The six charges on every trade',
          body: (
            <>
              <p>A share trade on NSE pays six charges, on the buy and the sell together:</p>
              <ul>
                <li><strong>Brokerage</strong>: what the broker takes for each order. Depending on the broker and the product, it is a flat fee, a percentage of the trade or nothing.</li>
                <li><strong>Securities transaction tax (STT)</strong>: the government's tax on the trade. Intraday pays it on the sell side only; delivery pays it on both sides, at a higher rate.</li>
                <li><strong>NSE transaction charge</strong>: the exchange's fee on the value traded, with the small investor protection fund charge.</li>
                <li><strong>SEBI turnover fee</strong>: the regulator's fee on the value traded.</li>
                <li><strong>Stamp duty</strong>: charged on the buy side only, lower for intraday than for delivery.</li>
                <li><strong>GST</strong>: charged on the brokerage and the exchange and SEBI fees, not on the trade itself.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'breakeven',
          title: 'What breakeven means',
          body: (
            <>
              <p>Breakeven is how far the price has to move in your favour before a trade pays for its own charges. The calculator shows it as a share of what you paid.</p>
              <p>On a small intraday move, the charges can take most of the profit or turn it into a loss. Knowing the number before you trade is the cheapest lesson in trading.</p>
            </>
          ),
        },
        {
          id: 'products',
          title: 'Intraday or delivery',
          body: (
            <>
              <p><strong>Intraday</strong> trades are bought and sold the same day. They pay less STT and stamp duty, so charges matter most when you trade often for small moves.</p>
              <p><strong>Delivery</strong> trades keep the shares overnight or longer. They pay STT on both sides. When you later sell shares from your demat account, your broker may add a depository charge, which this calculator leaves out.</p>
            </>
          ),
        },
        {
          id: 'source',
          title: 'Where the numbers come from',
          body: (
            <>
              <p>Our engine prices every round trip at NSE and SEBI rates, the same way it charges every paper trade on PolarBear. The figures are estimates at standard rates; your broker's contract note is the final word.</p>
              <p>To put every trade in your account through the same charges, use the <Link to="/tradebook-analyzer">tradebook analyzer</Link>. To practise with the charges on every order, try <Link to="/paper-trading">paper trading</Link>.</p>
            </>
          ),
        },
      ]}
    >
      <div className={styles.tool}>
        <Calculator onEditing={ignore} onAnswer={ignore} />
      </div>
    </PolicyPage>
  )
}

export function PaperTrading() {
  return (
    <PolicyPage
      path="/paper-trading"
      title="Paper trading for NSE, with every charge"
      searchTitle="Paper Trading App for NSE: Free Virtual Trading | PolarBear"
      description="Free paper trading, or virtual trading, for NSE stocks: charts, market depth, orders and positions, with brokerage, STT and every other charge on each trade."
      lede="Practise on NSE stocks with paper money. Every order fills on a simulated venue and pays the charges a real one would, so a paper profit is one you could have kept."
      nav={nav}
      sections={[
        {
          id: 'meaning',
          title: 'What is paper trading?',
          body: (
            <p>Paper trading, also called virtual trading or demo trading, is trading with pretend money on real market prices. It lets you learn how orders, positions and charges work before any real money is at risk.</p>
          ),
        },
        {
          id: 'what',
          title: 'What you get',
          body: (
            <ul>
              <li>A paper account with ₹1 lakh to ₹1 crore of paper money, and more accounts to try different styles.</li>
              <li>Watchlists, price charts, market depth and the day's news.</li>
              <li>An order ticket that prices the round trip before you place it.</li>
              <li>Orders, positions, holdings and funds, as a broker would show them.</li>
              <li>A daily loss budget: once the day's losses use it up, the account can only close positions for the rest of the day.</li>
            </ul>
          ),
        },
        {
          id: 'charges',
          title: 'Why the charges matter on paper',
          body: (
            <>
              <p>When paper trades skip charges, a strategy that trades often looks better than it could ever be with a real broker. PolarBear charges brokerage, STT, the exchange and SEBI fees, stamp duty and GST on every paper fill.</p>
              <p>See what one trade costs with the <Link to="/brokerage-calculator">brokerage calculator</Link>.</p>
            </>
          ),
        },
        {
          id: 'real',
          title: 'Is paper trading the same as real trading?',
          body: (
            <p>No. A paper order never moves the market, and there is no real money at stake. Use it to learn the platform, build habits and see what charges do to a strategy, not as a promise of what real trading will make.</p>
          ),
        },
        {
          id: 'safe',
          title: 'No real orders',
          body: (
            <p>PolarBear has no way to place a real order. It does not handle your money or your shares and is not a broker. Placing paper orders uses no credits.</p>
          ),
        },
        {
          id: 'next',
          title: 'Test an idea first',
          body: (
            <p>Before you trade a rule on paper, run it over past prices with the <Link to="/backtesting">backtester</Link>, charges included.</p>
          ),
        },
      ]}
    >
      <Start label="Start paper trading free" />
    </PolicyPage>
  )
}

export function TradebookAnalyzer() {
  return (
    <PolicyPage
      path="/tradebook-analyzer"
      title="Tradebook analyzer: what your trades really made"
      searchTitle="Tradebook Analyzer: Your Real P&L After Charges | PolarBear"
      description="Upload a tradebook CSV from Zerodha, Upstox, Angel One, Dhan or Groww, stocks or F&O, and see your real P&L after brokerage, STT, GST and every charge."
      lede="Drop your broker's tradebook CSV and see what your trades made after standard Indian charges, by symbol and round trip by round trip."
      nav={nav}
      sections={[
        {
          id: 'report',
          title: 'What the report shows',
          body: (
            <ul>
              <li>Your money from before charges to after them, in one picture.</li>
              <li>Profit and loss by symbol, and every round trip.</li>
              <li>Plain findings about your trading habits.</li>
              <li>On Pro, what each costly habit cost you in rupees, and what skipping it would have left.</li>
            </ul>
          ),
        },
        {
          id: 'journal',
          title: 'A trading journal that writes itself',
          body: (
            <p>A trading journal only helps if you keep it. The analyzer builds the review from your broker's file instead, so there is nothing to type in, and it counts the charges a hand-kept journal usually leaves out.</p>
          ),
        },
        {
          id: 'brokers',
          title: 'Works with Zerodha, Upstox, Angel One, Dhan and Groww',
          body: (
            <>
              <p>Tradebook CSV files from these brokers work as you download them, for stocks and F&O, futures and options alike. Other files work when their columns are named, such as symbol, side, quantity, price and time.</p>
              <p>Every broker offers the tradebook in its reports. On Zerodha, open Console, then Reports, then Tradebook, pick the dates and download the CSV.</p>
            </>
          ),
        },
        {
          id: 'why',
          title: 'Why your P&L can look better than it is',
          body: (
            <p>Many trading apps show profit and loss before charges on the positions screen. Over a month of frequent trades, the charges add up to a number most traders never see. The <Link to="/brokerage-calculator">brokerage calculator</Link> shows it for one trade; the analyzer shows it for all of them.</p>
          ),
        },
        {
          id: 'private',
          title: 'Your file stays yours',
          body: <p>Your file is read in memory to build your report, and it is not stored.</p>,
        },
        {
          id: 'cost',
          title: 'What it costs',
          body: <p>Your first Trade check is free. After that, each check uses credits, and the free plan starts you with credits to spend.</p>,
        },
      ]}
    >
      <Start label="Check my trades free" />
    </PolicyPage>
  )
}

export function Backtesting() {
  return (
    <PolicyPage
      path="/backtesting"
      title="Backtest a trading idea on NSE, after charges"
      searchTitle="Backtest Trading Strategies on NSE Data, No Code | PolarBear"
      description="Backtest a trading strategy on NSE data without code: write a rule, or let AI draft one from your idea, and test it with every Indian charge, year by year."
      lede="Write a trading rule in plain words, or describe an idea in English, and test it on past NSE prices with every Indian charge. An idea that needs tomorrow's price is refused."
      nav={nav}
      sections={[
        {
          id: 'how',
          title: 'How it works',
          body: (
            <ul>
              <li>Write a rule, or describe an idea in plain English and let PolarBear's AI draft the rule.</li>
              <li>Read the rule back in plain English, so you know it says what you meant.</li>
              <li>Backtest it on NSE data with every Indian charge.</li>
              <li>See the verdict and the account year by year, after charges.</li>
            </ul>
          ),
        },
        {
          id: 'future',
          title: 'Backtests that refuse to see the future',
          body: (
            <p>A backtest that uses a price it could not have known on the day, such as the day's close at the open, looks brilliant and fails in real trading. PolarBear refuses any rule that needs a price from the future.</p>
          ),
        },
        {
          id: 'charges',
          title: 'Charges included',
          body: (
            <p>Many ideas that look good before charges lose money after them. Every backtest pays brokerage, STT, the exchange and SEBI fees, stamp duty and GST, the same charges the <Link to="/brokerage-calculator">brokerage calculator</Link> shows.</p>
          ),
        },
        {
          id: 'playbook',
          title: 'A playbook of tested setups',
          body: (
            <p>Not sure where to start? Open a setup from the playbook. Each was tested on NSE from 2016 to 2026 with every Indian charge, and against a false discovery test that weeds out ideas that only looked good by luck.</p>
          ),
        },
        {
          id: 'limits',
          title: 'What a backtest is not',
          body: (
            <p>A backtest shows how a rule would have done on past prices. It is not a promise about the future and not investment advice. When a rule holds up, try it on <Link to="/paper-trading">paper</Link> before anything else. Backtests and drafted rules use credits.</p>
          ),
        },
      ]}
    >
      <Start label="Test my idea free" />
    </PolicyPage>
  )
}
