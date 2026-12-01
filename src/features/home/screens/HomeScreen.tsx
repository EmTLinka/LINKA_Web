import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { useMyMemories } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import GlobeHome from '@/features/home/GlobeHome'
import { formatJournalDate } from '@/features/journal/model'
import { thumbPathOf } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import type { MemoryPinData } from '@/features/world/components/MemoryPin'
import MyWorld from '@/features/world/components/MyWorld'
import { useMyWorld } from '@/features/world/data/useMyWorld'
import { useWorldPath } from '@/features/world/useWorldPath'
import AppShell from '@/layouts/AppShell'
import { useLocale } from '@/lib/i18n/LocaleContext'

/** Set by the Touch screen when it hands a fresh check-in over to My World. */
export type HomeArrivalState = { arrivalPlaceId?: string } | null

/**
 * Home is My World.
 *
 * It reads only the user's own world and LINKA's published places. Preview
 * scenarios never reach this screen — they live behind the dev-only
 * /preview/my-world route.
 *
 * The globe itself always rests on the same view of the earth. Places and
 * touches are drawn onto it once they arrive; they do not move the camera.
 *
 * The journal's memories are a second, quieter layer, shown only on a local
 * map — so they are fetched only once someone is on one, never while the
 * globe is turning — placed beside the land they belong to, never colouring it.
 * Community is fetched when someone reaches for its entry, not before: parsing
 * it on idle landed in the middle of map flights.
 */
export default function HomeScreen() {
  const { snapshot, discovery, ready } = useMyWorld()
  const { path, enter, back, home } = useWorldPath()
  const { state } = useLocation() as { state: HomeArrivalState }
  const navigate = useNavigate()
  // Read once: Back and Forward must not replay an arrival.
  const [arrivalPlaceId] = useState(() => state?.arrivalPlaceId ?? null)
  // A place whose card opens on arrival — by slug (a Place page's "explore on
  // the map") or by id (older links, another card's nearby place).
  const [params] = useSearchParams()
  const [openPlace] = useState(() => params.get('place'))
  const openPlaceId = openPlace ? (discovery.find((p) => p.slug === openPlace)?.id ?? openPlace) : null
  const memoryPins = useMemoryPins(ready && path.length === 2)

  return (
    <AppShell>
      <div className="relative h-full">
        {ready ? (
          <MyWorld
            snapshot={snapshot}
            discovery={discovery}
            arrivalPlaceId={arrivalPlaceId}
            openPlaceId={openPlaceId}
            path={path}
            onEnter={enter}
            onBack={back}
            onHome={home}
            memoryPins={memoryPins}
            onOpenMemory={(id) => navigate(`/moments/${id}`)}
          />
        ) : (
          <div className="h-full bg-canvas" />
        )}
        {ready && path.length === 0 && <GlobeHome onSeeSado={() => enter(['jp', 'sado'])} />}
      </div>
    </AppShell>
  )
}

/**
 * Past journal entries at LINKA places, one pin per place (the newest entry
 * opens). An entry in the person's own words has no point on the map, so it
 * stays in Moments only. Nothing here reads or writes visits.
 */
function useMemoryPins(onLocalMap: boolean): MemoryPinData[] {
  const { user } = useAuth()
  const { locale } = useLocale()
  // Once asked for, kept: going back up to Japan and down again needs no new request.
  const [wanted, setWanted] = useState(false)
  if (onLocalMap && user && !wanted) setWanted(true)
  const memories = useMyMemories(wanted)
  const { index } = usePlaces()

  const grouped = useMemo(() => {
    const byPlace = new Map<string, NonNullable<typeof memories.data>>()
    for (const m of memories.data ?? []) {
      if (m.kind !== 'past' || !m.place_id) continue
      byPlace.set(m.place_id, [...(byPlace.get(m.place_id) ?? []), m])
    }
    return [...byPlace].flatMap(([placeId, list]) => {
      const place = index?.byId.get(placeId)
      if (!place) return []
      const newest = [...list].sort((a, b) => (b.remembered_on ?? '').localeCompare(a.remembered_on ?? ''))[0]
      const cover = newest.memory_photos.find((p) => p.id === newest.cover_photo_id) ?? newest.memory_photos[0] ?? null
      return [{ newest, place, cover, count: list.length }]
    })
  }, [memories.data, index])

  const covers = useMemo(() => grouped.flatMap((g) => (g.cover ? [g.cover] : [])), [grouped])
  const urls = usePhotoUrls(covers)

  return useMemo(
    () =>
      grouped.map(({ newest, place, cover, count }) => ({
        id: newest.id,
        placeId: place.id,
        lat: place.lat,
        lng: place.lng,
        name: place.name,
        date: newest.remembered_on ? formatJournalDate(newest.remembered_on, (newest.date_precision as 'day') ?? 'day', locale) : '',
        count,
        photo: cover ? (urls[thumbPathOf(cover.storage_path)] ?? urls[cover.storage_path] ?? null) : null,
      })),
    [grouped, urls, locale],
  )
}
