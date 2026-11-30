import type { Locale } from '@/lib/i18n/locale'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The day within its year (the year heads the group): 8月5日 · 5 Aug · 8月 · 2018. */
export function shortDateOf(date: string, precision: 'day' | 'month' | 'year', locale: Locale): string {
  const [y, m, d] = date.split('-').map(Number)
  if (precision === 'year') return locale === 'en' ? String(y) : `${y}年`
  if (precision === 'month') return locale === 'en' ? MONTHS[m - 1] : `${m}月`
  return locale === 'en' ? `${d} ${MONTHS[m - 1]}` : `${m}月${d}日`
}
