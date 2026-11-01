// Recorded examples the landing's product scenes play (UI-SPEC 7.16, D-41): core's real answers for the
// example question and rule, and the shape of a trade check report, each labelled "Example" on the page.
// Series are thinned to 57 points for drawing.

export const RESEARCH = {
  question: 'How did RELIANCE do this year?',
  answer:
    'RELIANCE fell 25.82% from 2026-01-01 to 2026-10-30, from Rs 1,570.40 at the close before the window to Rs 1,164.90. Its lowest close was Rs 1,158.00 on 2026-10-28.',
  source: 'Symbol history, NSE bhavcopy (official end of day), 01 Jan 2026 to 30 Oct 2026',
  /** Steps in the shape and wording core streams them (contract section 1). */
  steps: [
    { id: 's1', label: 'Reading your question', detail: undefined },
    { id: 's2', label: 'Looking up daily prices for RELIANCE', detail: 'Daily closes, 1 Jan to 30 Oct 2026' },
    { id: 's3', label: 'Studying the results', detail: undefined },
    { id: 's4', label: 'Writing the answer', detail: undefined },
  ],
  check: { label: 'Checking every figure against NSE data', passed: 4, total: 4 },
  close: [
    1575.6, 1507.6, 1483.2, 1457.9, 1402.5, 1391.0, 1437.1, 1461.6, 1419.6, 1441.3, 1428.8, 1358.0, 1404.8, 1392.2, 1408.1, 1407.8, 1343.9,
    1304.7, 1350.2, 1365.0, 1362.1, 1388.9, 1463.6, 1435.2, 1361.8, 1359.7, 1367.0, 1320.0, 1291.0, 1258.8, 1328.8, 1309.5, 1318.1, 1303.5,
    1308.4, 1296.9, 1327.2, 1288.6, 1267.7, 1319.0, 1325.0, 1329.0, 1322.0, 1316.0, 1282.2, 1309.0, 1309.5, 1257.5, 1243.9, 1248.0, 1182.0,
    1186.4, 1170.3, 1215.0, 1209.0, 1196.2, 1164.9,
  ],
}

export const STRATEGY = {
  refusedIdea: "Buy when tomorrow's open will be higher than today's close",
  refusal: "it needs tomorrow's price",
  idea: 'Buy a dip in an uptrend and hold for a week',
  entry: 'close > sma(close, 200) and rsi(2) < 10',
  verdict: 'Does not work: it loses money after charges.',
  netBps: -17.1,
  trades: 4194,
  /** The account's equity, in lakh, 2016 to 2026. */
  equity: [
    100.0, 100.0, 100.0, 86.43, 89.68, 91.64, 84.68, 84.01, 79.59, 75.49, 70.55, 67.72, 68.15, 56.51, 58.09, 54.82, 54.29, 47.88, 50.55,
    53.35, 55.56, 39.82, 42.01, 44.66, 42.37, 40.97, 43.8, 47.14, 43.61, 43.41, 39.92, 38.75, 39.44, 39.92, 41.36, 41.16, 38.43, 38.04,
    39.06, 41.79, 45.3, 46.04, 48.79, 52.0, 52.27, 50.33, 47.1, 47.87, 47.32, 47.6, 48.32, 47.96, 48.27, 45.38, 44.75, 44.66, 43.24,
  ],
}

export const TRADE_CHECK = {
  file: 'tradebook-oct-2026.csv',
  coverage: '01 Oct 2026 to 30 Oct 2026: 140 fills read, 69 round trips.',
  /** Paise. */
  grossPnl: 603_230,
  charges: 617_818,
  netPnl: -14_588,
  winRate: 0.522,
  findings: [
    { tone: 'warn', text: 'Charges took 102% of your profit before charges (₹6,178 of ₹6,032).' },
    { tone: 'warn', text: 'You held losing trades 2.6 times longer than winning ones.' },
    { tone: 'warn', text: 'Your average loss (₹803) was bigger than your average win (₹732).' },
    { tone: 'muted', text: 'RELIANCE took 28% of all the money you traded.' },
  ],
} as const

/** Sectors and chances as core sent them for one session; the symbols stay hidden on public pages (D-46). */
export const PREDICTIONS = {
  leaders: ['NIFTY PHARMA', 'NIFTY METAL', 'NIFTY BANK', 'NIFTY AUTO', 'NIFTY ENERGY', 'NIFTY BANK'].map((sector) => ({ sector, chance: 0.552 })),
  laggards: ['Other', 'NIFTY CONSUMPTION', 'NIFTY BANK', 'Other', 'NIFTY ENERGY', 'NIFTY INFRA'].map((sector) => ({ sector, chance: 0.374 })),
}
