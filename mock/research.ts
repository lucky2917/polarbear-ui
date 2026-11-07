import { readFileSync } from 'node:fs'
import type { ApiErrorBody, AskAnswer } from '../src/data/contract.ts'
import { CORE_ERRORS } from './models.ts'

// Core's real symbol_history result for RELIANCE in 2026, served as the answer to any question.
const ANSWER: AskAnswer = JSON.parse(readFileSync(new URL('./fixtures/ask-answer.json', import.meta.url), 'utf8'))
const DECLINED: AskAnswer = {
  declined: 'I could not verify every figure, so I am not showing the answer: numbers not in the data: 25%.',
  sources: ANSWER.sources,
  charts: [],
  dataThrough: ANSWER.dataThrough,
}
// The shape core sends for a news question: the article cited inline with its full link, and as a source.
const ARTICLE = 'https://www.livemint.com/companies/news/reliance-q2-results'
const NEWS: AskAnswer = {
  answer: `Mint reported on 17 Oct 2026 that Reliance Industries posted its September quarter results (${ARTICLE}). This is news, not NSE data.`,
  sources: [{ tool: 'article', source: 'Mint: Reliance Q2 results', from: '2026-10-17', to: '2026-10-17', url: ARTICLE }],
  charts: [],
  dataThrough: ANSWER.dataThrough,
}
const MAX_QUESTION = 1000

type Reply = { status: number; body: AskAnswer | ApiErrorBody }

/**
 * The reply for `POST /v0/ask`, or undefined for any other route. A question naming TCS, INFY or WIPRO
 * gets the same core error as their analysis; one asking to predict is declined; one about news cites an article.
 */
export function researchRoute(route: string, body: unknown): Reply | undefined {
  if (route !== 'POST /v0/ask') return undefined
  const question = (body as { question?: unknown } | undefined)?.question
  if (typeof question !== 'string' || question.trim() === '' || question.length > MAX_QUESTION) {
    return { status: 400, body: { code: 'bad_request', message: `question must be 1 to ${MAX_QUESTION} characters` } }
  }
  const error = question.toUpperCase().match(/[A-Z]+/g)?.find((word) => Object.hasOwn(CORE_ERRORS, word))
  if (error) return { status: CORE_ERRORS[error][0], body: CORE_ERRORS[error][1] }
  if (/news/i.test(question)) return { status: 200, body: NEWS }
  return { status: 200, body: /predict/i.test(question) ? DECLINED : ANSWER }
}
