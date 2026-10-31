import { ApiError } from '../data/api.ts'
import { formatShare, formatTime } from '../format.ts'

const SIZES = new Map([[1, 'Full'], [0.5, 'Half'], [0, 'Stopped']])

/** The agent's position size for the day; a size core adds later shows as a percent. */
export const sizeLabel = (size: number) => SIZES.get(size) ?? formatShare(size, 0)

/** Core's ISO time as IST `HH:mm:ss`; core writes IST when it leaves the offset out. Text that does not parse is shown as sent. */
export function istClock(at: string): string {
  const ms = Date.parse(/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(at) ? at : `${at}+05:30`)
  return Number.isNaN(ms) ? at : formatTime(ms)
}

/** Why one session's journal is not on screen. */
export function dayFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Could not reach the engine.'
  if (error.status === 404) return 'The agent wrote no journal for this session.'
  if (error.code === 'core_unavailable') return "This session's journal could not be read."
  return 'The engine could not answer. Try again.'
}
