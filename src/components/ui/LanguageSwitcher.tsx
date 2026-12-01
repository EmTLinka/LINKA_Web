import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMessages } from '@/lib/i18n/useMessages'
import { LOCALE_NAMES, LOCALES, type Locale } from '@/lib/i18n/locale'

/** Short, and each in the language itself. */
const SHORT: Record<Locale, string> = { ja: '日本語', en: 'EN', 'zh-Hans': '中文' }

/**
 * The three languages, always in view: 日本語 / EN / 中文.
 *
 * Each is its own button with a 44px touch target. The current one is filled.
 * Choosing one re-renders in place; nothing reloads.
 */
export default function LanguageSwitcher({ className = 'relative' }: { className?: string }) {
  const { locale, setLocale } = useLocale()
  const copy = useMessages()

  return (
    // Positioning comes only from `className`: a default `relative` alongside a
    // caller's `absolute` would win and pin it to the wrong side.
    <div
      role="group"
      aria-label={copy.language.label}
      className={cn(
        'pointer-events-auto flex items-center rounded-full bg-paper-lit/90 px-0.5 shadow-[0_1px_2px_rgba(51,48,43,0.08)] ring-1 ring-graphite/12 backdrop-blur-sm',
        className,
      )}
    >
      {LOCALES.map((option, i) => (
        <span key={option} className="flex items-center">
          {i > 0 && (
            <span aria-hidden className="text-[0.68rem] text-graphite-faint">
              /
            </span>
          )}
          <button
            type="button"
            lang={option}
            aria-label={LOCALE_NAMES[option]}
            aria-pressed={option === locale}
            onClick={() => setLocale(option)}
            className="group flex min-h-11 min-w-11 items-center justify-center rounded-full px-0.5 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
          >
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-[0.78rem] leading-none tracking-[0.02em]',
                option === locale ? 'bg-graphite text-paper-lit' : 'text-graphite group-hover:bg-graphite/[0.06]',
              )}
            >
              {SHORT[option]}
            </span>
          </button>
        </span>
      ))}
    </div>
  )
}
