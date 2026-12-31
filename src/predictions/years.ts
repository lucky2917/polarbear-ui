// The history's year files, read once a visit and shared by every page that draws them.

import { useEffect, useState } from 'react'
import type { EdgeHistoryYear } from '../data/contract.ts'
import { fetchEdgeHistoryYear, type HistoryResult } from '../data/models.ts'

export type YearAnswer = { year: number; result?: HistoryResult<EdgeHistoryYear>; failed?: boolean }
type YearAnswers = { key?: string; list: YearAnswer[] }

/** A year's answer replaces any earlier one for it, so asking again never shows a year twice. */
const answered = (a: YearAnswers, key: string, answer: YearAnswer): YearAnswers => ({
  key,
  list: [...(a.key === key ? a.list.filter((y) => y.year !== answer.year) : []), answer],
})

// Each year's file is large, so one read serves the visit until the record itself is updated; a failure is not kept.
const yearFiles = new Map<string, Promise<HistoryResult<EdgeHistoryYear>>>()

function yearFile(updatedAt: string, year: number): Promise<HistoryResult<EdgeHistoryYear>> {
  const key = `${updatedAt}|${year}`
  const found = yearFiles.get(key)
  if (found) return found
  const file = fetchEdgeHistoryYear(String(year))
  yearFiles.set(key, file)
  file.catch(() => yearFiles.delete(key))
  return file
}

/**
 * Every year's days for the heatmap and the track record, asked for together and shown as each one arrives, newest first, so the record
 * fills in year by year rather than all at once after the slowest.
 */
export function useYears(updatedAt: string | undefined, years: number[] | undefined, attempt: number): YearAnswer[] {
  const key = updatedAt && years ? `${updatedAt}|${years.join(',')}` : undefined
  const [answers, setAnswers] = useState<YearAnswers>({ list: [] })
  useEffect(() => {
    if (!key) return
    let alive = true
    const [stamp, list] = key.split('|')
    for (const year of list.split(',').map(Number)) {
      yearFile(stamp, year).then(
        (result) => alive && setAnswers((a) => answered(a, key, { year, result })),
        () => alive && setAnswers((a) => answered(a, key, { year, failed: true })),
      )
    }
    return () => {
      alive = false
    }
  }, [key, attempt])
  return answers.key === key ? answers.list : []
}
