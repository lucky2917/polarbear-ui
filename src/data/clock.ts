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
      return `Open · ${countdown(left)} left`
    case 'closed':
      return left < 12 * 60 * MINUTE ? `Closed · opens in ${countdown(left)}` : `Closed · opens ${at}`
    case 'holiday':
      return `Holiday · opens ${at}`
  }
}

/** D-98: the part of the trading day the app's accent follows. */
export type SessionTone = 'dawn' | 'session' | 'dusk' | 'closed'

const IST_OFFSET_MS = 19_800_000
const CLOSE_MINUTE = 15 * 60 + 30

/**
 * Dawn from midnight to the open on a day the market opens, the session while it is open, dusk from the close to
 * midnight on a day it opened, and closed on weekends and holidays. Only the engine's phase and next change decide
 * whether the market opens, so an NSE holiday is never mistaken for a trading day.
 */
export function sessionTone(phase: SessionPhase, nextChange: number, now: number): SessionTone {
  if (phase === 'open') return 'session'
  if (phase === 'preopen') return 'dawn'
  if (phase === 'holiday') return 'closed'
  const day = (t: number) => Math.floor((t + IST_OFFSET_MS) / 86_400_000)
  if (day(nextChange) === day(now)) return 'dawn'
  const ist = new Date(now + IST_OFFSET_MS)
  const weekday = ist.getUTCDay() >= 1 && ist.getUTCDay() <= 5
  return weekday && ist.getUTCHours() * 60 + ist.getUTCMinutes() >= CLOSE_MINUTE ? 'dusk' : 'closed'
}

/** `2d 8h` until a change more than a day away, else the usual countdown. */
export function longCountdown(ms: number): string {
  const hours = Math.floor(Math.max(0, ms) / 3_600_000)
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : countdown(ms)
}
