import { env } from '@/lib/env'
import type { Locale } from '@/lib/i18n/locale'

/** Which public text: the Edge Function reads the text itself (never sent from here). */
export type TranslationSource = { kind: 'suggestion'; id: string; field: 'reason' } | { kind: 'memory'; id: string; field: 'note' | 'idea' }

export type TranslationProblem = 'quota' | 'busy' | 'failed'

/** Translations already fetched on this page visit. */
const seen = new Map<string, Promise<string>>()

/**
 * The text in `target`, by DeepL through the translate Edge Function, which
 * keeps each translation so it is made once. Throws a TranslationProblem.
 */
export function translate(source: TranslationSource, target: Locale): Promise<string> {
  const key = `${source.kind}:${source.id}:${source.field}:${target}`
  const known = seen.get(key)
  if (known) return known
  const pending = (async () => {
    const response = await fetch(`${env.supabaseUrl()}/functions/v1/translate`, {
      method: 'POST',
      headers: { apikey: env.supabasePublishableKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...source, target }),
    })
    const body = (await response.json().catch(() => null)) as { text?: string; error?: string } | null
    if (response.ok && body?.text) return body.text
    throw (body?.error === 'quota' ? 'quota' : response.status === 429 ? 'busy' : 'failed') satisfies TranslationProblem
  })()
  seen.set(key, pending)
  pending.catch(() => seen.delete(key))
  return pending
}
