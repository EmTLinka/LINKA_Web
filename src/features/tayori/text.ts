import { useSyncExternalStore } from 'react'

import type { Locale } from '@/lib/i18n/locale'

/**
 * しまのたより — helpers shared by the page, its teasers and the nav tab.
 *
 * Copy and figures live in src/content/shima-no-tayori.json (the handoff's
 * single source). That file names Simplified Chinese `zh`; the app calls it
 * `zh-Hans`. Import only the keys you need from the JSON, by name, so the
 * nav and the Touch screen do not carry the whole page.
 */

export type Text = { ja: string; en: string; zh: string }

export function pick(text: Text, locale: Locale): string {
  return locale === 'zh-Hans' ? text.zh : text[locale]
}

/** The language segment of a shareable link: /ja/tayori, /en/tayori, /zh/tayori. */
export const URL_LANG: Record<Locale, string> = { ja: 'ja', en: 'en', 'zh-Hans': 'zh' }

export function localeFromUrl(segment: string | undefined): Locale | null {
  const lower = segment?.toLowerCase()
  if (lower === 'ja' || lower === 'en') return lower
  if (lower === 'zh' || lower === 'zh-hans') return 'zh-Hans'
  return null
}

export const tayoriPath = (locale: Locale) => `/${URL_LANG[locale]}/tayori`

/** The tab is "on" anywhere under /tayori, with or without a language. */
export const isTayoriPath = (pathname: string) => /^\/(?:[a-z]{2}(?:-hans)?\/)?tayori\/?$/i.test(pathname)

/**
 * The small dot on the tab: shown until this device has opened the issue
 * dated `updated` (meta.updated in the JSON). A new issue brings it back.
 */
const SEEN_KEY = 'linka.tayori.seen'
const listeners = new Set<() => void>()

function readSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

export function markTayoriSeen(updated: string) {
  try {
    if (window.localStorage.getItem(SEEN_KEY) === updated) return
    window.localStorage.setItem(SEEN_KEY, updated)
  } catch {
    // Private browsing: the dot simply stays for this visit.
  }
  for (const listener of listeners) listener()
}

export function useTayoriUnseen(updated: string): boolean {
  const seen = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    readSeen,
    () => null,
  )
  return seen !== updated
}
