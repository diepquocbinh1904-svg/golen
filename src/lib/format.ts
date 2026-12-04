const VI = 'vi-VN'

export function formatNumber(value: number, maxFractionDigits = 0): string {
  return new Intl.NumberFormat(VI, { maximumFractionDigits: maxFractionDigits }).format(value)
}

export function formatKg(value: number): string {
  return formatNumber(value, 1)
}

/** Signed change, e.g. "−0,6" / "+1,2". Uses a real minus sign. */
export function formatSigned(value: number, digits = 1): string {
  const abs = formatNumber(Math.abs(value), digits)
  if (value > 0) return `+${abs}`
  if (value < 0) return `−${abs}`
  return abs
}

export function formatLongDate(date: Date, timeZone: string): string {
  const s = new Intl.DateTimeFormat(VI, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(date)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(VI, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(date)
}
