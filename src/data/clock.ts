import type { SessionPhase } from './contract.ts'

const MINUTE = 60_000
const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short' })
const hhmm = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })

/** `2h 14m`, `4m 10s`: a countdown, with seconds only in the last hour. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${s % 60}s`
}

/** UI-SPEC 7.2a: the session clock from the engine's phase and its next change, never the browser's idea of the market. */
export function sessionClock(phase: SessionPhase, nextChange: number, now: number): string {
  const left = nextChange - now
  const at = `${weekday.format(nextChange)} ${hhmm.format(nextChange)}`
  switch (phase) {
    case 'preopen':
      return `Pre-open · opens in ${countdown(left)}`
    case 'open':
      return `Open · ${countdown(left)} to close`
    case 'closed':
      return left < 12 * 60 * MINUTE ? `Closed · opens in ${countdown(left)}` : `Closed · opens ${at}`
    case 'holiday':
      return `Holiday · opens ${at}`
  }
}
