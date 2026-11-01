// What each model is and how it was tested, as polarbear-core's spec records it (CORE-SPEC
// sections 1 and 4). Every figure was measured on data the model never trained on.

export type ModelCard = { name: string; does: string; built: string; trained: string; evidence: string[] }

export const MODEL_CARDS: ModelCard[] = [
  {
    name: 'Morning Edge',
    does: 'Before the open, ranks the 500 most traded stocks by their chance to beat the average stock from open to close, and names the top and bottom 25.',
    built: '3 LightGBM seeds on 63 inputs from the evening before: prices, delivery, F&O open interest and filings.',
    trained: 'Every session from 2016 to the day before; settings chosen on 2024 and 2025.',
    evidence: [
      '2026 test year: +21.7 bps a trade after 7 bps of costs, t 5.7.',
      '64% of sessions won.',
      'Said 55.0% for its top picks; 54.2% beat the average.',
    ],
  },
  {
    name: 'Big-move risk',
    does: 'The chance of an unusually large move in the next 30 minutes. A warning, never a direction.',
    built: 'LightGBM on 31 intraday inputs, asked only on the half hours it was trained for.',
    trained: 'Before 2026; tested May to October 2026.',
    evidence: ['AUC 0.72 against 0.64 for a time-of-day and volatility baseline.', 'Its stated chances matched what happened across its range.'],
  },
  {
    name: 'Trading agent',
    does: "Each morning buys 12 and sells 12 of Morning Edge's picks on its paper account, inside fixed risk gates, and closes everything by 15:15.",
    built: "Our basket builder and risk gates: 10% of the money in one stock, 30% in one sector, a 1.5% daily loss stop, half size after a 5% fall, and no order above 0.5% of a stock's daily turnover.",
    trained: "Nothing of its own to train: it trades Morning Edge's picks, and each year was replayed with models that never saw that year.",
    evidence: [
      'Replays of 2024, 2025 and 2026: profitable in every year after every charge; worst fall under 3.6%.',
      'Made money in 12 of 12 market falls of 10% or more from 2024 to 2026.',
      'First live paper day: 2 November 2026.',
    ],
  },
  {
    name: 'Research brain',
    does: 'Answers questions about NSE stocks in plain English, using only our 16 data tools.',
    built: 'A language model on our own rented GPU server, allowed to answer only from what our tools return; our checker rejects any number, date or symbol the tools did not give.',
    trained: 'Not trained on our data: its instructions, tools and checker are ours, written and tested here.',
    evidence: ['100 fresh questions: 100% right; 3 needed a second try to pass the checker.', "100 questions in people's own words, Hinglish included: 98% right."],
  },
  {
    name: 'Strategy Builder',
    does: 'Turns a trading idea in plain English into a rule and tests it honestly on NSE since 2016.',
    built: 'The research brain writes the rule; our backtester runs it with next-day fills, every Indian charge, a liquidity cap, years it was not shaped on, and every market fall of 10% or more.',
    trained: 'The rule language, its checks and the backtester are ours.',
    evidence: ['100 fresh ideas: all 100 written as the right rule.', 'Refuses ideas that peek at the future, every time in testing.'],
  },
]

export type Placement = { part: string; where: string; when: string }

// Where each part of PolarBear runs and when, as the scheduled jobs set it.
export const RUNS_ON: Placement[] = [
  { part: 'Engine: live prices, paper venue, ledger', where: 'This Mac (Rust, Postgres)', when: 'Trading days, 08:40 to 16:05' },
  { part: 'Collectors and the point-in-time store', where: 'This Mac', when: 'Every evening at 19:30' },
  { part: 'Morning Edge', where: 'This Mac', when: '08:50 on trading days' },
  { part: 'Pre-open snapshot', where: 'This Mac', when: '09:06 on trading days' },
  { part: 'Trading agent', where: 'This Mac, paper account', when: 'Orders 09:03 to 09:14, closes by 15:15' },
  { part: 'Challenger strategy', where: 'This Mac, its own paper account', when: '09:04 on trading days' },
  { part: 'Live alerts and the big-move model', where: 'This Mac', when: '09:00 to 15:30' },
  { part: 'Research brain', where: 'Rented GPU server, over a private tunnel', when: 'While it is switched on' },
  { part: 'Products service (desk, builder, playbook)', where: 'This Mac, behind the engine', when: 'Always on with the engine' },
  { part: 'Health checks, daily seal, nightly comparison', where: 'This Mac', when: 'From 3 November 2026' },
  { part: 'The app', where: 'Your browser', when: 'Any time' },
]

export type Safeguard = { name: string; what: string }

export const SAFEGUARDS: Safeguard[] = [
  { name: 'Pre-trade checks', what: 'No trade unless the data is fresh, at least 400 stocks are ranked and prices look sane.' },
  { name: 'Risk gates', what: 'Fixed limits no model can change: 10% a stock, 30% a sector, a 1.5% daily loss stop.' },
  { name: 'Number checker', what: 'Every number, date and symbol in an answer must come from the data, or the answer is not shown.' },
  { name: 'Daily seal', what: "Each morning's picks and orders are fingerprinted before the open, so the record cannot be changed later." },
  { name: 'Nightly comparison', what: "The agent's live fills are checked against its replay every evening." },
  { name: 'Health alerts', what: 'Every scheduled job is checked once it is due, and a missing one raises an alert.' },
  { name: 'Paper only', what: 'No real order is ever placed.' },
]
