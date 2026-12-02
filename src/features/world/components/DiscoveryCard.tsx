import { useEffect } from 'react'
import { Link } from 'react-router-dom'

import PlaceHighlights from '@/features/places/components/PlaceHighlights'
import PlaceSheet from '@/features/places/components/PlaceSheet'
import { highlightsFor, photoPending } from '@/features/places/highlights'
import { recordPlaceView } from '@/features/memories/extras'
import { nearbyPlaces } from '@/features/places/nearby'
import { usePlaceExtras } from '@/data/places'
import type { DiscoveryPlace } from '@/features/world/model/types'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

type DiscoveryCardProps = {
  place: DiscoveryPlace
  shown: boolean
  onClose: () => void
  /** `YYYY-MM-DD` at the place when the user first touched it; null if never. */
  visitedOn?: string | null
  /** Other discoverable places, for "More LINKA places nearby". */
  others?: readonly DiscoveryPlace[]
  onOpenOther?: (id: string) => void
}

/**
 * A place, opened from the map — the Place Sheet on warm paper.
 *
 * Before a visit it carries nothing of the viewer's own: no date, no :))),
 * and it never says "visited". A memory someone marked public can show its
 * photograph and its words here. Looking is not touching. After a visit, the
 * same sheet opens from the place's Memory Card and says when.
 *
 * It rises from the navigation rather than hanging from its mark, because it
 * carries more than a name; the map above stays in view.
 */
export default function DiscoveryCard({ place, shown, onClose, visitedOn = null, others = [], onOpenOther }: DiscoveryCardProps) {
  const copy = useMessages()
  const tab = shown ? 0 : -1
  const addHere = useMemoryMessages().map.addHere
  const extras = usePlaceExtras(shown ? place.id : null, place.regionId ?? null)
  const highlights = place.slug ? highlightsFor(place.slug) : null
  // Only real published places (they have a page) count a view.
  useEffect(() => {
    if (shown && place.slug) recordPlaceView(place.id)
  }, [shown, place.id, place.slug])

  return (
    <section
      aria-label={visitedOn ? place.name : copy.a11y.discoverable(place.name, place.nameLatin)}
      aria-hidden={!shown}
      className={cn(
        'absolute inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-30 max-h-[74dvh] overflow-y-auto overscroll-contain rounded-2xl pb-5',
        'bg-paper-lit',
        'shadow-[0_0_0_0.5px_rgba(51,48,43,0.07),0_12px_36px_-14px_rgba(80,112,128,0.3)]',
        'transition-[opacity,translate] duration-500 ease-calm',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
      )}
    >
      {/* A zero-height sticky row: the ✕ stays reachable while scrolling and never narrows the photo. */}
      <div className="sticky top-0 z-10 h-0">
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.place.close}
          tabIndex={tab}
          className="absolute right-2 top-2 flex size-9 items-center justify-center rounded-full bg-paper-lit/85 text-graphite-soft shadow-[0_0_0_0.5px_rgba(51,48,43,0.12)] outline-none backdrop-blur-sm focus-visible:ring-1 focus-visible:ring-graphite/30"
        >
          <svg aria-hidden viewBox="0 0 10 10" className="size-2.5">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="overflow-hidden rounded-t-2xl">
        <PlaceSheet
          place={{
            ...place,
            hero:
              place.hero ??
              (place.image
                ? { src: place.image.src, srcSet: place.image.src, alt: place.image.alt, credit: place.image.credit, sourceUrl: null, license: null, licenseUrl: null }
                : null),
          }}
          visitedOn={visitedOn}
          placeId={place.id}
          extras={extras}
          progress={place.progress ?? null}
          tabIndex={tab}
          scope={{ placeId: place.id, regionId: place.regionId ?? null, regionName: place.regionName ?? null }}
          others={nearbyPlaces(place, others.filter((o) => o.regionId === place.regionId)).map((o) => ({
            id: o.id,
            name: o.name,
            nameLatin: o.nameLatin,
            hero: o.hero ?? null,
            distance: o.distance,
          }))}
          onOpenOther={onOpenOther}
          activities={place.activities}
          highlights={highlights ? <PlaceHighlights highlights={highlights} tabIndex={tab} /> : null}
          photoPlaceholder={Boolean(place.slug && photoPending(place.slug))}
        >
          {/* From the map, with this place already chosen. */}
          {place.slug && (
            <Link
              to={`/moments/new?place=${encodeURIComponent(place.slug)}`}
              tabIndex={tab}
              className="mt-4 flex min-h-11 items-center justify-center rounded-full bg-graphite text-[0.82rem] text-paper-lit"
            >
              ＋ {addHere}
            </Link>
          )}
        </PlaceSheet>
      </div>
    </section>
  )
}
