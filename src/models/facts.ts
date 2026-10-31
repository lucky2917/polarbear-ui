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
    name: 'Chronos-2 ranges',
    does: 'For one stock now, the range the price should end in 30 and 60 minutes from now, eight times in ten.',
    built: 'Chronos-2 fine-tuned on NSE 5-minute bars, reading 512 bars, widened 1.07 and 1.08.',
    trained: 'Bars before May 2026; widening chosen on May and June 2026.',
    evidence: ['July to October 2026: the 80% range held 80.2% (30 min) and 80.5% (60 min) of 378,393 moves.'],
  },
  {
    name: 'Big-move risk',
    does: 'The chance of an unusually large move in the next 30 minutes. A warning, never a direction.',
    built: 'LightGBM on 31 intraday inputs, asked only on the half hours it was trained for.',
    trained: 'Before 2026; tested May to October 2026.',
    evidence: ['AUC 0.72 against 0.64 for a time-of-day and volatility baseline.', 'Its stated chances matched what happened across its range.'],
  },
  {
    name: 'FinBERT filings',
    does: "Reads each material NSE filing as it is published and gives its tone for the alerts.",
    built: 'ProsusAI FinBERT, cached by filing text.',
    trained: 'Pretrained on financial text; not fine-tuned by us.',
    evidence: ['Used to flag filings, not to trade on alone.'],
  },
]
