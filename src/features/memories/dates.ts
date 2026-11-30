/**
 * Visit dates are calendar dates — what the camera or the person says — and are
 * never converted between time zones. "Today" is the device's own today, not
 * UTC's (in Japan before 9 a.m. those differ).
 */
export function localDateOf(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export type Precision = 'day' | 'month' | 'year'

/** What an input holds, as the stored date (a month or year is its first day); null when incomplete or in the future. */
export function storedDateOf(value: string, precision: Precision, today: string = localDateOf()): string | null {
  const full =
    precision === 'year'
      ? /^\d{4}/.test(value) ? `${value.slice(0, 4)}-01-01` : null
      : precision === 'month'
        ? /^\d{4}-\d{2}/.test(value) ? `${value.slice(0, 7)}-01` : null
        : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
  if (!full || full < '1900-01-01' || full > today) return null
  // 2026-02-31 is not a day.
  const [y, m, d] = full.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? full : null
}
