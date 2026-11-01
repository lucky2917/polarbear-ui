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

const istDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })

/** `20 Oct 2026`, the IST date of an instant. */
export function formatDate(ms: number): string {
  return istDate.format(ms)
}

/** The time for an instant on or after `todayStart`, the date and time for an older one. */
export function formatStamp(ms: number, todayStart: number): string {
  return ms >= todayStart ? formatTime(ms) : `${formatDate(ms)} ${formatTime(ms)}`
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

const money = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** `₹1,23,456.78`; negative money keeps its sign before the symbol. */
export function formatMoney(paise: number): string {
  const sign = paise < 0 ? '-' : ''
  return `${sign}₹${money.format(Math.abs(paise) / 100)}`
}

/** `+₹1,234.50` or `-₹12.00`: money that is a change. */
export function formatMoneyChange(paise: number): string {
  return paise > 0 ? `+${formatMoney(paise)}` : formatMoney(paise)
}

const LAKH = 1e5
const CRORE = 1e7

/** Rupees in lakh or crore from one lakh up: `₹12.40 L`, `₹1.24 Cr`. */
export function formatMoneyCompact(paise: number): string {
  const rupees = Math.abs(paise) / 100
  const sign = paise < 0 ? '-' : ''
  if (rupees >= CRORE) return `${sign}₹${(rupees / CRORE).toFixed(2)} Cr`
  if (rupees >= LAKH) return `${sign}₹${(rupees / LAKH).toFixed(2)} L`
  return formatMoney(paise)
}

/** A price move with its sign, in rupees: `+12.35`. */
export function formatChange(paise: number): string {
  const text = money.format(Math.abs(paise) / 100)
  return paise > 0 ? `+${text}` : paise < 0 ? `-${text}` : text
}

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** Shares or volume: `45,210`, compact from one lakh: `1.84 Cr`. */
export function formatVolume(n: number): string {
  if (n >= CRORE) return `${(n / CRORE).toFixed(2)} Cr`
  if (n >= LAKH) return `${(n / LAKH).toFixed(2)} L`
  return whole.format(n)
}

export function formatQty(n: number): string {
  return whole.format(n)
}

/** A risk limit or its current value, in the limit's unit. */
export function formatLimit(value: number, unit: 'percent' | 'count'): string {
  return unit === 'percent' ? `${value.toFixed(1)}%` : formatQty(value)
}

/** ▲ or ▼ by the sign; nothing for no change (UI-SPEC 5.1: never colour alone). */
export function arrow(n: number): string {
  return n > 0 ? '▲' : n < 0 ? '▼' : ''
}

/** A plan or pack price in whole rupees: `₹699`, `₹5,999`; paise show only when there are any. */
export function formatRupees(paise: number): string {
  return paise % 100 === 0 ? `₹${whole.format(paise / 100)}` : formatMoney(paise)
}

/** `1 credit`, `3 credits`, `Free` for none. */
export function formatCredits(n: number): string {
  if (n === 0) return 'Free'
  return `${formatQty(n)} credit${n === 1 ? '' : 's'}`
}

/** `8 to 12 credits`: what a question paid by effort usually costs. */
export function formatCreditRange({ low, high }: { low: number; high: number }): string {
  return low === high ? formatCredits(low) : `${formatQty(low)} to ${formatQty(high)} credits`
}
