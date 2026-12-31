import type { Experience, FirstWant, MeProfile, TradesKind } from '../data/contract.ts'

type Choice<T> = { value: T; label: string; line: string }
export type Step =
  | { field: 'trades'; question: string; choices: Choice<TradesKind>[] }
  | { field: 'experience'; question: string; choices: Choice<Experience>[] }
  | { field: 'firstWant'; question: string; choices: Choice<FirstWant>[] }

export const STEPS: Step[] = [
  {
    field: 'trades',
    question: 'What do you trade?',
    choices: [
      { value: 'intraday', label: 'Intraday', line: 'In and out the same day' },
      { value: 'delivery', label: 'Delivery', line: 'Held for days or longer' },
      { value: 'both', label: 'Both', line: 'A bit of each' },
    ],
  },
  {
    field: 'experience',
    question: 'How much have you traded?',
    choices: [
      { value: 'new', label: 'New to it', line: 'Learning how it works' },
      { value: 'some', label: 'Some experience', line: 'A few months to a couple of years' },
      { value: 'experienced', label: 'Experienced', line: 'Years of trading' },
    ],
  },
  {
    field: 'firstWant',
    question: 'What do you want to see first?',
    choices: [
      { value: 'trade_check', label: 'Trade review', line: 'What my trades really made after charges' },
      { value: 'strategy', label: 'Strategy Builder', line: 'Test a trading idea on ten years of NSE' },
      { value: 'research', label: 'Research Desk', line: 'Ask about a stock and get checked figures' },
      { value: 'predictions', label: 'Predictions', line: "Today's expected outperformers and underperformers" },
    ],
  },
]

const SCREENS: Record<FirstWant, { path: string; name: string }> = {
  trade_check: { path: '/trades', name: 'Trade review' },
  strategy: { path: '/strategies', name: 'Strategy Builder' },
  research: { path: '/research', name: 'Research Desk' },
  predictions: { path: '/predictions', name: 'Predictions' },
}

/** UI-SPEC D-44: the screen the person asked for first; skipped, Trade review, which is free and quick. */
export function firstScreen(firstWant: FirstWant | null): { path: string; name: string } {
  return SCREENS[firstWant ?? 'trade_check']
}

export const NO_ANSWERS: MeProfile = { trades: null, experience: null, firstWant: null, onboarded: false }
