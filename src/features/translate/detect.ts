import type { Locale } from '../../lib/i18n/locale.ts'

/**
 * A rough guess at which of the app's languages a text is written in, enough
 * to decide whether to offer a translation: kana means Japanese; Chinese
 * characters without kana, Chinese; mostly Latin letters, English. Anything
 * else (emoji only, numbers) is null and offers nothing.
 */
export function guessLanguage(text: string): Locale | null {
  const sample = text.slice(0, 600)
  if (/[぀-ヿ]/.test(sample)) return 'ja'
  const han = (sample.match(/[一-鿿]/g) ?? []).length
  const latin = (sample.match(/[A-Za-z]/g) ?? []).length
  if (han > 0 && han >= latin / 4) return 'zh-Hans'
  if (latin >= 3) return 'en'
  return null
}

/** Whether a reader in `locale` may want this text translated. */
export function offersTranslation(text: string | null | undefined, locale: Locale): boolean {
  if (!text?.trim()) return false
  const guess = guessLanguage(text)
  return guess !== null && guess !== locale
}
