/**
 * URL rules for a place suggestion.
 *
 * The reason is prose. A web address belongs in `reference_url`, which is
 * stored and opened only as `https://` — so `javascript:` and `data:` cannot
 * become a link. The same rules are enforced in the database
 * (20261209100000_suggestion_url_policy.sql); keep the two in step.
 */

const SHORTENERS = [
  'bit.ly',
  'bitly.com',
  't.co',
  'goo.gl',
  'tinyurl.com',
  'tiny.cc',
  'tiny.one',
  'tiny.pl',
  'ow.ly',
  'is.gd',
  'v.gd',
  'buff.ly',
  'adf.ly',
  'bit.do',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  'rebrand.ly',
  't.ly',
  'lnkd.in',
  'youtu.be',
  'amzn.to',
  'fb.me',
  'wp.me',
  'short.io',
  'short.gy',
  'clck.ru',
  'db.tt',
  'qr.ae',
  'cur.lv',
  'ity.im',
  'q.gs',
  'po.st',
  'bc.vc',
  'j.mp',
  'tr.im',
  'lnk.to',
  'zpr.io',
  'b.link',
  'x.co',
  'u.to',
  's.id',
  'soo.gd',
  'bl.ink',
  'gg.gg',
] as const

const SHORTENER = new RegExp(`(?:^|[^a-z0-9.])(?:${SHORTENERS.map((domain) => domain.replaceAll('.', '\\.')).join('|')})(?:[^a-z0-9.]|$)`)

/** Scheme, or `www.`, with spaces allowed where people try to hide them. */
const EXPLICIT_URL = /https? *: *\/ *\/|www *\./

/**
 * Fold lookalikes before the check: fullwidth letters, invisible characters,
 * and runs of whitespace. Mirrors `suggestion_url_scan` in the database.
 */
export function scanForUrl(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u00AD\u200B\u200C\u200D\u2060\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[ \t\n\r\f\v\u2028\u2029]+/g, ' ')
}

/** True when the prose contains a web address that must be rejected. */
export function reasonContainsUrl(value: string): boolean {
  const scanned = scanForUrl(value)
  return EXPLICIT_URL.test(scanned) || SHORTENER.test(scanned)
}

/**
 * An absolute `https://` address with a dotted host. No other scheme, no
 * `user:pass@host`, no backslash, no whitespace or control characters.
 */
const HTTPS_REFERENCE =
  /^https:\/\/[^\u0000-\u0020\u007F@\\/?#]+(?:\.[^\u0000-\u0020\u007F@\\/?#]+)+(?:\:[0-9]{2,5})?(?:[/?#][^\u0000-\u0020\u007F\\]*)?$/i

export function isHttpsReferenceUrl(value: string): boolean {
  const link = value.trim()
  if (!link || link.length > 2000 || !HTTPS_REFERENCE.test(link)) return false
  try {
    const url = new URL(link)
    return url.protocol === 'https:' && url.username === '' && url.password === '' && url.hostname.includes('.')
  } catch {
    return false
  }
}

/** Raised before a suggestion is sent, so the screen can point at the field. */
export class SuggestionUrlRejected extends Error {
  readonly field: 'reason' | 'link'

  constructor(field: 'reason' | 'link') {
    super(field === 'reason' ? 'reason_contains_url' : 'reference_url_https_only')
    this.name = 'SuggestionUrlRejected'
    this.field = field
  }
}

export function assertSuggestionUrls(reason: string, referenceUrl: string | null): void {
  if (reasonContainsUrl(reason)) throw new SuggestionUrlRejected('reason')
  if (referenceUrl && !isHttpsReferenceUrl(referenceUrl)) throw new SuggestionUrlRejected('link')
}
