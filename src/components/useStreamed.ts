// One streamed action's life (UI-SPEC 8a): its live log, then the result, a pause for credits with a way to
// resume, or a failure; a 402 or a Pro feature also opens the plan sheet (8b). Shared by the Ask drawer, the
// Research Desk, the Strategy Builder and Trade check.

import { useState } from 'react'
import { sheetFor, type Sheet } from '../billing/Sheets.tsx'
import { ApiError } from '../data/api.ts'
import { refreshBilling } from '../data/platform.ts'
import { Paused, postStreamed, type Log } from '../data/steps.ts'
import { describeFailure, type Failure } from '../strategies/describe.ts'

// Core keeps a paused question for 24 hours; after that its resume id answers 404.
const EXPIRED: Failure = { reason: 'Your saved progress has expired. Ask again to start fresh.' }

export type Run<T> =
  | { state: 'running'; log?: Log }
  | { state: 'done'; log?: Log; result: T }
  | { state: 'paused'; log?: Log; resume: string; estimate?: number }
  | { state: 'failed'; log?: Log; failed: Failure }

/** `path` streams the action; `resumePath` continues one paused for credits (contract section 10). */
export function useStreamed<T>(path: string, resumePath?: string, coreText?: Map<string, string>) {
  const [run, setRun] = useState<Run<T>>()
  const [sheet, setSheet] = useState<Sheet>()

  async function go(body: unknown, from?: Log, url = path): Promise<T | undefined> {
    const before = run
    let latest = from
    setRun({ state: 'running', log: from })
    try {
      const result = await postStreamed<T>(url, body, (log) => {
        latest = log
        setRun({ state: 'running', log })
      }, from)
      setRun({ state: 'done', log: latest, result })
      return result
    } catch (error) {
      if (error instanceof Paused) {
        setRun({ state: 'paused', log: latest, resume: error.resume, estimate: error.estimate })
        return undefined
      }
      const plan = sheetFor(error)
      if (plan) {
        // The sheet says it calmly (8b); a refused resume stays paused so it can go on after a top-up.
        setSheet(plan)
        setRun(from ? before : undefined)
        return undefined
      }
      const expired = url === resumePath && error instanceof ApiError && error.status === 404
      setRun({ state: 'failed', log: latest, failed: expired ? EXPIRED : describeFailure(error, coreText) })
      return undefined
    } finally {
      void refreshBilling()
    }
  }

  return {
    run,
    sheet,
    closeSheet: () => setSheet(undefined),
    start: (body: unknown) => go(body),
    /** Continues a paused action from the same step, in the same log. */
    resume: () => (run?.state === 'paused' && resumePath ? go({ resume: run.resume }, run.log, resumePath) : Promise.resolve(undefined)),
    reset: () => setRun(undefined),
  }
}
