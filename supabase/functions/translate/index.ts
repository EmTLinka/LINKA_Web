// Translate a piece of public, user-written text into the reader's language.
//
//   POST /functions/v1/translate
//   apikey: <publishable key>
//   { "kind": "suggestion", "id": "<uuid>", "field": "reason", "target": "en" }
//   { "kind": "memory",     "id": "<uuid>", "field": "note" | "idea", "target": "zh-Hans" }
//   → { "text": "…", "source": "JA" }
//
// The browser names WHICH public text, never the text itself: the function
// reads it with the service role and translates only what anyone may already
// read — a suggestion's public reason while it is public, the note or idea of
// a memory saved public with its words (shows_words). Nothing else can be
// sent through it, so the translation quota cannot be spent on arbitrary text.
// Each (text, language) is translated once and kept in public.translations.
//
// Secrets: DEEPL_API_KEY (DeepL API Free). DEEPL_API_URL overrides the host
// for a Pro key. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by
// the platform. Deployed with --no-verify-jwt: guests read these texts too.

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const TARGETS = { ja: 'JA', en: 'EN-US', 'zh-Hans': 'ZH-HANS' } as const
type Target = keyof typeof TARGETS
const FIELDS = { suggestion: ['reason'], memory: ['note', 'idea'] } as const
type Kind = keyof typeof FIELDS

const PUBLIC_SUGGESTION = ['open', 'under_review', 'contacting_partner', 'approved', 'published']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

/** PostgREST as the service role. */
async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new Error('supabase_env_missing')
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
}

/** The public text, or null when it is not public (or not there). */
async function publicText(kind: Kind, id: string, field: string): Promise<string | null> {
  if (kind === 'suggestion') {
    const response = await rest(`place_suggestions?id=eq.${id}&select=status,public_reason`)
    const rows = (await response.json()) as { status: string; public_reason: string | null }[]
    const row = rows[0]
    return row && PUBLIC_SUGGESTION.includes(row.status) ? row.public_reason : null
  }
  const response = await rest(`memories?id=eq.${id}&select=visibility,shows_words,note,idea`)
  const rows = (await response.json()) as { visibility: string; shows_words: boolean; note: string | null; idea: string | null }[]
  const row = rows[0]
  if (!row || row.visibility !== 'public' || !row.shows_words) return null
  return field === 'idea' ? row.idea : row.note
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  let body: { kind?: string; id?: string; field?: string; target?: string }
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  const { kind, id, field, target } = body
  if (kind !== 'suggestion' && kind !== 'memory') return json({ error: 'bad_kind' }, 400)
  if (!id || !UUID.test(id)) return json({ error: 'bad_id' }, 400)
  if (!field || !(FIELDS[kind] as readonly string[]).includes(field)) return json({ error: 'bad_field' }, 400)
  if (!target || !(target in TARGETS)) return json({ error: 'bad_target' }, 400)

  try {
    const source = (await publicText(kind, id, field))?.trim()
    if (!source) return json({ error: 'not_public' }, 404)
    const hash = await sha256(source)

    const key = `kind=eq.${kind}&source_id=eq.${id}&field=eq.${field}&target=eq.${encodeURIComponent(target)}&source_hash=eq.${hash}`
    const cached = (await (await rest(`translations?${key}&select=text`)).json()) as { text: string }[]
    if (cached[0]) return json({ text: cached[0].text, cached: true })

    const apiKey = Deno.env.get('DEEPL_API_KEY')
    if (!apiKey) return json({ error: 'not_configured' }, 503)
    const host = Deno.env.get('DEEPL_API_URL') ?? 'https://api-free.deepl.com'
    const deepl = await fetch(`${host}/v2/translate`, {
      method: 'POST',
      headers: { Authorization: `DeepL-Auth-Key ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: [source], target_lang: TARGETS[target as Target] }),
    })
    // 456: the month's free characters are used up. 429: too many at once.
    if (deepl.status === 456) return json({ error: 'quota' }, 503)
    if (deepl.status === 429) return json({ error: 'busy' }, 429)
    if (!deepl.ok) return json({ error: 'translate_failed' }, 502)
    const result = (await deepl.json()) as { translations?: { text: string; detected_source_language?: string }[] }
    const translated = result.translations?.[0]?.text?.trim()
    if (!translated) return json({ error: 'translate_failed' }, 502)

    await rest('translations', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates' },
      body: JSON.stringify({ kind, source_id: id, field, target, source_hash: hash, text: translated }),
    })
    return json({ text: translated, source: result.translations?.[0]?.detected_source_language ?? null })
  } catch {
    return json({ error: 'translate_failed' }, 500)
  }
})
