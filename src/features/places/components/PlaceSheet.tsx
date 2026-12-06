import { type ReactNode } from 'react'

import type { RegionProgress } from '@/data/journey'
import type { PlaceExtras } from '@/data/places'
import NearbyPlaces, { type NearbyPlace } from '@/features/places/components/NearbyPlaces'
import PlaceHero from '@/features/places/components/PlaceHero'
import PlaceSafety, { type SafetyScope } from '@/features/places/components/PlaceSafety'
import type { Hero, LocalizedText, Practical } from '@/features/places/localize'
import TayoriTeaser from '@/features/tayori/TayoriTeaser'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { formatCalendarDate, HTML_LANG, type Locale } from '@/lib/i18n/locale'
import { useMessages } from '@/lib/i18n/useMessages'

/** Everything the sheet can say about a place. All of it real and sourced. */
export type SheetPlace = {
  name: string
  nameLatin: string
  locality: string | null
  summary: LocalizedText | null
  practical: Practical | null
  officialUrl: string | null
  sources: readonly { url: string; publisher: string | null }[]
  hero: Hero | null
  /** Dev-preview only: the sheet says the content is a sample. */
  sampleNote?: string
}

type PlaceSheetProps = {
  place: SheetPlace
  /** `YYYY-MM-DD` at the place when first touched, or null if never. */
  visitedOn: string | null
  extras: PlaceExtras
  progress: RegionProgress
  /**
   * A notice shown above the place — supplied by the caller. Production passes
   * none; the dev-only emergency demonstration passes its clearly-labelled one.
   */
  notice?: ReactNode
  /** Put the official safety section first, right under the notice. */
  safetyFirst?: boolean
  /** Hero loading: eager for a landing page's first image, lazy in a card. */
  heroPriority?: boolean
  /** `-1` while the surface holding the sheet is hidden. */
  tabIndex?: number
  /** Which rows of the safety list belong to this place, and which to its region. */
  scope?: SafetyScope
  /**
   * Other discoverable LINKA places, shown last in the order given (nearest
   * first, see `nearbyPlaces`); tapping one opens it.
   */
  others?: readonly NearbyPlace[]
  onOpenOther?: (id: string) => void
  /**
   * Only the photo, identity and introduction — for the NFC landing before
   * the visitor has chosen a path. The details follow once they have.
   */
  compact?: boolean
  /** Extra content under the identity (the check-in status, actions). */
  children?: ReactNode
  /** Curated things to do, shown after the official links. */
  activities?: readonly { title: string; detail: string }[]
  /** Set on a real place page. The name sits on the photograph. */
  placeId?: string | null
  /** Shown last, after the things to do (the map's place card: everyone's diaries). */
  footer?: ReactNode
  /** A place-specific section (local businesses), shown before the nearby places. */
  highlights?: ReactNode
  /** No photograph chosen yet: a quiet placeholder stands where it will go. */
  photoPlaceholder?: boolean
  /** The way into しまのたより under the introduction: 'touched' on the Touch screen. */
  tayori?: 'touched' | 'direct'
}

/**
 * The Place Sheet: one place, in the order a visitor needs it — the shared
 * presentation behind the map's place card, /place/:slug and /t/:publicId.
 *
 *   photo → name → visited or not → what it is → who is here today →
 *   how much of the region you have explored → what is on → hours, fees →
 *   visitor notes → the official site and where every fact came from.
 *
 * The same warm paper and graphite as the Touch Memory Card, with the
 * photograph giving it a face. Official safety (110 / 119, the city's
 * warnings and evacuation sites, hazard maps: only what official sources
 * publish, never a route of our own) follows the practical details; the dev
 * emergency preview can still place it first, under its own notice.
 */
export default function PlaceSheet({
  place,
  visitedOn,
  extras,
  progress,
  notice = null,
  safetyFirst = false,
  heroPriority = false,
  tabIndex = 0,
  compact = false,
  scope,
  others = [],
  onOpenOther,
  children,
  activities = [],
  placeId = null,
  footer = null,
  highlights = null,
  photoPlaceholder = false,
  tayori = 'direct',
}: PlaceSheetProps) {
  const copy = useMessages()
  const { locale } = useLocale()
  const fallbacks = [
    ...new Set([place.summary, place.practical].flatMap((part) => (part?.fallback ? [part.locale] : []))),
  ]
  const rows = place.practical?.rows ?? []
  const hours = rows.filter((row) => row.key === 'hours' || row.key === 'closed')
  const fees = rows.filter((row) => row.key === 'admission')
  const access = rows.filter((row) => row.key === 'access')

  return (
    <article className="text-graphite">
      {place.hero && placeId && (
        <div className="relative mx-5 mt-4 overflow-hidden rounded-2xl bg-[#e9e4da]">
          <div className="relative aspect-[16/10]">
            <PlaceHero hero={place.hero} priority={heroPriority} tabIndex={tabIndex} fill />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-4 pb-4 pt-14">
            <PlaceIdentity place={place} visitedOn={visitedOn} locale={locale} onPhoto fallbacks={fallbacks} />
          </div>
        </div>
      )}
      {place.hero && !placeId && <PlaceHero hero={place.hero} priority={heroPriority} tabIndex={tabIndex} />}
      {!place.hero && photoPlaceholder && (
        <div className="mx-5 mt-4 flex aspect-[16/10] items-center justify-center rounded-2xl bg-[#e9e4da]">
          <span className="text-[0.62rem] tracking-[0.14em] text-graphite-faint">{copy.place.photoComingSoon}</span>
        </div>
      )}

      <div className={cn('px-5', place.hero || placeId ? 'pt-4' : 'pt-5')}>
        {notice}
        {safetyFirst && (extras.safety.length > 0 || extras.safetyFailed) && (
          <div className="mb-5">
            <PlaceSafety extras={extras} scope={scope} tabIndex={tabIndex} emphasised />
          </div>
        )}

        {!(place.hero && placeId) && (
          <PlaceIdentity place={place} visitedOn={visitedOn} locale={locale} fallbacks={fallbacks} />
        )}
        {place.hero && placeId && <PlaceAbout place={place} fallbacks={fallbacks} />}

        {children}

        {!compact && (extras.visitors !== null || progress) && (
          <div className="mt-5 grid grid-cols-1 gap-2">
            {extras.visitors !== null && (
              <Module>
                <span className="text-[1.1rem] font-light tabular-nums">{extras.visitors}</span>
                <span className="ml-2 text-[0.72rem] text-graphite-soft">{copy.sheet.visitorsToday(extras.visitors)}</span>
              </Module>
            )}
            {progress && progress.total > 0 && (
              <Module>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[0.72rem] tracking-[0.06em] text-graphite-soft">{copy.sheet.explore(progress.region)}</span>
                  <span className="text-[0.86rem] tabular-nums">{copy.sheet.progress(progress.visited, progress.total)}</span>
                </div>
                <div aria-hidden className="mt-2 h-[3px] overflow-hidden rounded-full bg-graphite/[0.08]">
                  <div
                    className="h-full rounded-full bg-[var(--color-meadow)]"
                    style={{ width: `${Math.round((progress.visited / progress.total) * 100)}%` }}
                  />
                </div>
              </Module>
            )}
          </div>
        )}

        {!compact && extras.events.length > 0 && (
          <Section title={copy.sheet.events}>
            <ul className="space-y-2.5">
              {extras.events.map((event) => {
                const t = pickTranslation(event.place_event_translations, locale)
                if (!t) return null
                return (
                  <li key={event.id}>
                    <p lang={HTML_LANG[t.locale]} className="text-[0.8rem]">{t.row.title}</p>
                    <p className="text-[0.64rem] text-graphite-soft tabular-nums">
                      {formatCalendarDate(event.starts_at, locale)}
                      {event.ends_at ? ` – ${formatCalendarDate(event.ends_at, locale)}` : ''}
                      {event.status === 'cancelled' ? ' · ✕' : ''}
                    </p>
                  </li>
                )
              })}
            </ul>
          </Section>
        )}

        {!compact && hours.length > 0 && (
          <Section title={copy.place.hours}>
            <Rows rows={hours} practical={place.practical!} />
          </Section>
        )}
        {!compact && fees.length > 0 && (
          <Section title={copy.sheet.fees}>
            <Rows rows={fees} practical={place.practical!} />
          </Section>
        )}
        {!compact && access.length > 0 && (
          <Section title={copy.place.access}>
            <Rows rows={access} practical={place.practical!} />
          </Section>
        )}
        {!compact && place.practical?.asOf && (
          <p className="mt-2 text-[0.6rem] leading-snug tracking-[0.03em] text-graphite-faint">
            {copy.place.asOf(formatCalendarDate(place.practical.asOf, locale))}
          </p>
        )}

        {/* Official safety, after the practical details (once: not again when the preview put it first). */}
        {!compact && !safetyFirst && (extras.safety.length > 0 || extras.safetyFailed) && (
          <PlaceSafety extras={extras} scope={scope} tabIndex={tabIndex} emphasised={false} />
        )}

        {/* After what the reader came for (hours, fees, access), before the official site. */}
        {!compact && <TayoriTeaser variant={tayori} className="mt-6" />}

        {!compact && place.officialUrl && (
          <a
            href={place.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={tabIndex}
            className="mt-6 flex min-h-11 items-center justify-between rounded-xl px-3.5 text-[0.8rem] tracking-[0.04em] ring-1 ring-graphite/15 outline-none focus-visible:ring-graphite/40"
          >
            {copy.place.official}
            <span aria-hidden className="text-graphite-soft">↗</span>
          </a>
        )}

        {!compact && place.sources.length > 0 && (
          <details className="mt-3 text-[0.62rem] text-graphite-faint">
            <summary tabIndex={tabIndex} className="min-h-9 cursor-pointer py-2 tracking-[0.06em] outline-none">
              {copy.place.sources}
            </summary>
            <ul className="space-y-1 break-all pb-2">
              {place.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer" tabIndex={tabIndex} className="underline-offset-2 hover:underline">
                    {source.publisher ? `${source.publisher} — ` : ''}
                    {source.url.replace(/^https:\/\//, '')}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}

        {!compact && highlights}

        {!compact && others.length > 0 && onOpenOther && (
          <Section title={copy.sheet.otherPlaces}>
            <NearbyPlaces places={others} onOpen={onOpenOther} tabIndex={tabIndex} />
          </Section>
        )}

        {!compact && activities.length > 0 && (
          <Section title={copy.place.activities}>
            <ul className="space-y-2.5 border-l border-graphite/10 pl-3">
              {activities.map((activity) => (
                <li key={activity.title}>
                  <p className="text-[0.76rem] tracking-[0.02em] text-graphite">{activity.title}</p>
                  <p className="mt-0.5 text-[0.7rem] font-light leading-snug text-graphite-soft">{activity.detail}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {footer}

        {place.sampleNote && <p className="mt-4 text-[0.56rem] tracking-[0.06em] text-graphite-faint">{place.sampleNote}</p>}
      </div>
    </article>
  )
}

function Rows({ rows, practical }: { rows: Practical['rows']; practical: Practical }) {
  const copy = useMessages()
  return (
    <dl lang={HTML_LANG[practical.locale]} className="space-y-1.5">
      {rows.map((row) => (
        <div key={row.key}>
          {row.key === 'closed' && <dt className="text-[0.6rem] tracking-[0.1em] text-graphite-soft">{copy.place.closed}</dt>}
          <dd className="text-[0.78rem] font-light leading-snug">{row.text}</dd>
        </div>
      ))}
    </dl>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1.5 text-[0.58rem] uppercase tracking-[0.22em] text-graphite-soft">{title}</h3>
      {children}
    </section>
  )
}

function Module({ children }: { children: ReactNode }) {
  return <div className="rounded-xl bg-white/60 px-3.5 py-2.5 ring-1 ring-graphite/[0.07]">{children}</div>
}

/** The place's name, when it was visited, and what it is. On the photograph, or on the paper when there is none. */
function PlaceIdentity({
  place,
  visitedOn,
  locale,
  onPhoto = false,
  fallbacks,
}: {
  place: SheetPlace
  visitedOn: string | null
  locale: Locale
  onPhoto?: boolean
  fallbacks: readonly Locale[]
}) {
  const copy = useMessages()
  const quiet = onPhoto ? 'text-white/75' : 'text-graphite-soft'
  const body = onPhoto ? 'text-white' : 'text-graphite'
  return (
    <div className={onPhoto ? '[text-shadow:0_1px_2px_rgba(0,0,0,0.55)]' : undefined}>
      <h2 lang="ja" className={cn('text-[1.5rem] font-light leading-tight tracking-[0.08em]', body)}>
        {place.name}
      </h2>
      <p className={cn('mt-1 text-[0.6rem] uppercase tracking-[0.24em]', quiet)}>{place.nameLatin}</p>
      <p className={cn('mt-2.5 flex flex-wrap items-center gap-x-2 text-[0.66rem] tracking-[0.08em]', quiet)}>
        <VisitMark visited={Boolean(visitedOn)} className={onPhoto ? 'text-white/80' : undefined} />
        <span className={visitedOn ? body : undefined}>
          {visitedOn ? `${copy.sheet.visited} · ${formatCalendarDate(visitedOn, locale)}` : copy.sheet.notVisited}
        </span>
        {place.locality && <span>· {place.locality}</span>}
      </p>
      {/* On a photograph only the name and the visit: a long introduction ran up into the credit. */}
      {!onPhoto && <PlaceAbout place={place} fallbacks={fallbacks} />}
    </div>
  )
}

/** The place's introduction (and which language it is in, when not the reader's). */
function PlaceAbout({ place, fallbacks }: { place: SheetPlace; fallbacks: readonly Locale[] }) {
  const copy = useMessages()
  return (
    <>
      {fallbacks.length > 0 && (
        <p className="mt-3 text-[0.62rem] leading-snug tracking-[0.03em] text-graphite-faint">
          {copy.place.fallback(fallbacks.map((l) => copy.language.names[l]).join(' / '))}
        </p>
      )}
      {place.summary && (
        <p lang={HTML_LANG[place.summary.locale]} className="mt-2 text-[0.86rem] font-light leading-relaxed tracking-[0.02em] text-graphite">
          {place.summary.text}
        </p>
      )}
    </>
  )
}

/** ○ before a visit, :))) after — the same marks the map uses. */
function VisitMark({ visited, className }: { visited: boolean; className?: string }) {
  return visited ? (
    <svg aria-hidden viewBox="0 0 13 10" className={cn('h-2.5 w-3 text-graphite/60', className)}>
      <circle cx="1.6" cy="5" r="1.3" fill="currentColor" />
      <g fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round">
        <path d="M4.6 3.1a2.7 2.7 0 0 1 0 3.8" />
        <path d="M7.3 1.7a4.7 4.7 0 0 1 0 6.6" opacity="0.75" />
        <path d="M10 0.6a6.3 6.3 0 0 1 0 8.8" opacity="0.5" />
      </g>
    </svg>
  ) : (
    <svg aria-hidden viewBox="0 0 10 10" className={cn('size-2.5 text-graphite/55', className)}>
      <circle cx="5" cy="5" r="3.8" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

function pickTranslation<T extends { locale: string }>(rows: T[], locale: Locale): { row: T; locale: Locale } | null {
  for (const l of [locale, 'en', 'ja'] as Locale[]) {
    const row = rows.find((r) => r.locale === l)
    if (row) return { row, locale: l }
  }
  return null
}
