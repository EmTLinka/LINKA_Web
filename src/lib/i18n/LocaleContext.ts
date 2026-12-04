import { createContext, useContext } from 'react'

import type { Locale } from '@/lib/i18n/locale'

export type LocaleContextValue = {
  locale: Locale
  /**
   * `remember: false` is for a language that arrives in a link (/en/tayori):
   * it applies to this visit, and neither this device nor the account keeps it.
   */
  setLocale: (locale: Locale, options?: { remember?: boolean }) => void
}

export const LocaleContext = createContext<LocaleContextValue | null>(null)

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext)
  if (!value) throw new Error('useLocale must be used inside <LocaleProvider>.')
  return value
}
