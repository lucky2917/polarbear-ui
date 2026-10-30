// UI-SPEC C-2: what the engine did not send is shown as this glyph, never as zero.
export const MISSING = '—'

const istTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

export function formatTime(ms: number): string {
  return istTime.format(ms)
}

export function formatPercent(pct: number, decimals = 2): string {
  const number = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: 'exceptZero',
  })
  return `${number.format(pct)}%`
}

/** A chance or a share (0 to 1) as an unsigned percent. */
export function formatShare(p: number, decimals = 1): string {
  return `${(p * 100).toFixed(decimals)}%`
}

const bps = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})

export function formatBps(n: number): string {
  return `${bps.format(n)} bps`
}

const price = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatPrice(paise: number): string {
  return price.format(paise / 100)
}

// Sessions are IST calendar days, so they are read and shown in UTC to avoid any shift.
const sessionDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' })
const sessionDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long' })

export function formatSession(session: string): string {
  return sessionDate.format(Date.parse(`${session}T00:00:00Z`))
}

export function sessionWeekday(session: string): string {
  return sessionDay.format(Date.parse(`${session}T00:00:00Z`))
}
