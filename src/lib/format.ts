function safeZone(tz: string): string | undefined {
  if (!tz) return undefined
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz } catch { return undefined }
}

export function fmtNumber(n: number, locale: string): string {
  return n.toLocaleString(locale)
}

export function fmtDateTime(ts: number, locale: string, tz: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: safeZone(tz) }).format(ts)
}

export function fmtDate(ts: number, locale: string, tz: string, style: 'medium' | 'long' = 'long'): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: style, timeZone: safeZone(tz) }).format(ts)
}

export function fmtTime(ts: number, locale: string, tz: string): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: safeZone(tz) }).format(ts)
}

/** Calendar-day key in the report's time zone, used for day separators. */
export function dayKey(ts: number, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: safeZone(tz) }).format(ts)
}

export function monthsBetween(a: number, b: number): number {
  const da = new Date(a), db = new Date(b)
  let m = (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth())
  if (db.getUTCDate() < da.getUTCDate()) m--
  return Math.max(0, m)
}

export function fmtBytes(n: number): string {
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++ }
  return `${n.toFixed(i > 1 ? 1 : 0)} ${u[i]}`
}

export function mapUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps?q=${lat},${lon}`
}
