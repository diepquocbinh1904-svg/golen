import type { ISODate } from '../types/domain'

/** Calendar date (YYYY-MM-DD) of an instant in a given timezone. */
export function localDate(at: Date | string, timeZone: string): ISODate {
  const d = typeof at === 'string' ? new Date(at) : at
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Add days to a calendar date (pure date math, no timezone drift). */
export function addDays(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const a = Date.UTC(...(from.split('-').map(Number) as [number, number, number]))
  const b = Date.UTC(...(to.split('-').map(Number) as [number, number, number]))
  return Math.round((b - a) / 86_400_000)
}

/** Monday-based weekday index 0..6 of a calendar date */
export function weekdayIndex(date: ISODate): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Value for <input type="datetime-local"> in the given timezone */
export function toDateTimeLocalValue(at: Date | string, timeZone: string): string {
  const d = typeof at === 'string' ? new Date(at) : at
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`
}

/** Parse a datetime-local value interpreted in the given timezone → ISO instant */
export function fromDateTimeLocalValue(value: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  // offset of the zone at that moment
  const asZone = new Date(new Date(guess).toLocaleString('en-US', { timeZone }))
  const asUtc = new Date(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' }))
  const offset = asZone.getTime() - asUtc.getTime()
  return new Date(guess - offset).toISOString()
}
