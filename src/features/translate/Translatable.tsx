import { useState } from 'react'

import { translate, type TranslationProblem, type TranslationSource } from '@/features/translate/api'
import { guessLanguage, offersTranslation } from '@/features/translate/detect'
import { cn } from '@/lib/cn'
import { HTML_LANG } from '@/lib/i18n/locale'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * Someone's own words, with "Translate" when they are in another language
 * than the one the reader chose. Translated in place (DeepL); "Show
 * original" goes back. The words themselves are never changed.
 */
export default function Translatable({
  text,
  source,
  className,
  buttonClassName,
}: {
  text: string
  source: TranslationSource
  className?: string
  buttonClassName?: string
}) {
  const copy = useMessages()
  const { locale } = useLocale()
  const [state, setState] = useState<{ for: string; text: string } | 'loading' | TranslationProblem | null>(null)
  const translated = state && typeof state === 'object' && state.for === locale ? state.text : null
  const offer = offersTranslation(text, locale)
  const original = guessLanguage(text)

  async function run() {
    setState('loading')
    try {
      setState({ for: locale, text: await translate(source, locale) })
    } catch (problem) {
      setState((problem as TranslationProblem) ?? 'failed')
    }
  }

  return (
    <>
      <p lang={translated ? HTML_LANG[locale] : original ? HTML_LANG[original] : undefined} className={className}>
        {translated ?? text}
      </p>
      {offer && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.66rem] text-graphite-soft">
          {translated ? (
            <>
              <button type="button" onClick={() => setState(null)} className={cn('min-h-8 underline decoration-graphite/30 underline-offset-4', buttonClassName)}>
                {copy.translate.original}
              </button>
              <span className="text-graphite-faint">{copy.translate.by}</span>
            </>
          ) : (
            <button type="button" disabled={state === 'loading'} onClick={() => void run()} className={cn('min-h-8 underline decoration-graphite/30 underline-offset-4 disabled:opacity-60', buttonClassName)}>
              {state === 'loading' ? copy.translate.working : copy.translate.action}
            </button>
          )}
          {(state === 'quota' || state === 'busy' || state === 'failed') && (
            <span role="alert" className="text-[#a0442c]">{state === 'quota' ? copy.translate.quota : copy.translate.failed}</span>
          )}
        </p>
      )}
    </>
  )
}
