import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { useCommunityList } from '@/data/community'
import { useMyMemories, useMyVisits } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { communityMediaUrl } from '@/features/community/api'
import GlobeHome from '@/features/home/GlobeHome'
import type { MemoryRecord } from '@/features/memories/api'
import { thumbPathOf } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import type { MemoryPinData } from '@/features/world/components/MemoryPin'
import MyWorld from '@/features/world/components/MyWorld'
import type { SuggestionPinData } from '@/features/world/components/SuggestionPin'
import PlaceMemorySheet, { isPlacedMemory, memoryDate } from '@/features/world/components/PlaceMemorySheet'
import { useMyWorld } from '@/features/world/data/useMyWorld'
import { useWorldPath } from '@/features/world/useWorldPath'
import AppShell from '@/layouts/AppShell'
/** Set by the Touch screen when it hands a fresh check-in over to My World. */
export type HomeArrivalState = { arrivalPlaceId?: string; freshPlaceId?: string } | null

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
 * A journal entry that names a LINKA place colours that place. The pins are
 * the second layer, drawn only on a local map, beside the land they belong to.
 * Community is fetched when someone reaches for its entry, not before: parsing
 * it on idle landed in the middle of map flights.
 */
export default function HomeScreen() {
  const { snapshot, discovery, ready } = useMyWorld()
  const { path, enter, back, home } = useWorldPath()
  const { state } = useLocation() as { state: HomeArrivalState }
  // Read once: Back and Forward must not replay an arrival.
  const [arrivalPlaceId] = useState(() => state?.arrivalPlaceId ?? null)
  // A memory saved a moment ago (the journal form hands it over): its place's colour spreads once.
  const [freshPlaceId] = useState(() => state?.freshPlaceId ?? null)
  const navigate = useNavigate()
  // A place whose card opens on arrival — by slug (a Place page's "explore on
  // the map") or by id (older links, another card's nearby place).
  const [params] = useSearchParams()
  const [openPlace] = useState(() => params.get('place'))
  const openPlaceId = openPlace ? (discovery.find((p) => p.slug === openPlace)?.id ?? openPlace) : null
  const memoryPins = useMemoryPins(ready && path.length === 2)
  const suggestionPins = useSuggestionPins(ready && path.length === 2)
  const [memoryPlaceId, setMemoryPlaceId] = useState<string | null>(null)
  const [profilePlaceId, setProfilePlaceId] = useState<string | null>(null)
  const [profileRequest, setProfileRequest] = useState(0)
  // The sheet belongs to the local map. Leaving the island puts it away.
  useEffect(() => {
    if (path.length < 2) setMemoryPlaceId(null)
  }, [path])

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
            openMemoryPlaceId={memoryPlaceId}
            onOpenMemory={(placeId) => setMemoryPlaceId((current) => (current === placeId ? null : placeId))}
            onCloseMemory={() => setMemoryPlaceId(null)}
            profilePlaceId={profilePlaceId}
            profileRequest={profileRequest}
            freshPlaceId={freshPlaceId}
            suggestionPins={suggestionPins}
            onOpenSuggestion={(id) => navigate(`/community/suggestions/${id}`)}
          />
        ) : (
          <div className="h-full bg-canvas" />
        )}
        {memoryPlaceId && (
          <PlaceMemorySheet
            placeId={memoryPlaceId}
            onClose={() => setMemoryPlaceId(null)}
            onOpenProfile={() => {
              setProfilePlaceId(memoryPlaceId)
              setProfileRequest((n) => n + 1)
              setMemoryPlaceId(null)
            }}
          />
        )}
        {ready && path.length === 0 && <GlobeHome onSeeSado={() => enter(['jp', 'sado'])} />}
      </div>
    </AppShell>
  )
}

/**
 * One standing pin per place that has a memory: a past entry, or a visit the
 * person wrote about. A touch with no words stays green land and gets no pin.
 * An entry in the person's own words, with no LINKA place, stays in Moments.
 */
function useMemoryPins(onLocalMap: boolean): MemoryPinData[] {
  const { user } = useAuth()
  // Once asked for, kept: going back up to Japan and down again needs no new request.
  const [wanted, setWanted] = useState(false)
  if (onLocalMap && user && !wanted) setWanted(true)
  const memories = useMyMemories(wanted)
  const visits = useMyVisits()
  const { index } = usePlaces()

  const visitDates = useMemo(() => {
    const dates = new Map<string, string>()
    for (const visit of visits.data ?? []) dates.set(visit.id, visit.local_date)
    return dates
  }, [visits.data])

  const grouped = useMemo(() => {
    const byPlace = new Map<string, MemoryRecord[]>()
    for (const memory of memories.data ?? []) {
      if (!memory.place_id || !isPlacedMemory(memory)) continue
      const list = byPlace.get(memory.place_id)
      if (list) list.push(memory)
      else byPlace.set(memory.place_id, [memory])
    }
    return [...byPlace].flatMap(([placeId, list]) => {
      const place = index?.byId.get(placeId)
      if (!place) return []
      const newest = [...list].sort(
        (a, b) => memoryDate(b, visitDates).localeCompare(memoryDate(a, visitDates)) || b.created_at.localeCompare(a.created_at),
      )[0]
      const withPhoto = list.find((memory) => memory.memory_photos.length > 0) ?? newest
      const cover =
        withPhoto.memory_photos.find((photo) => photo.id === withPhoto.cover_photo_id) ?? withPhoto.memory_photos[0] ?? null
      const visibility: MemoryPinData['visibility'] = list.every((memory) => memory.visibility === 'public') ? 'public' : 'private'
      const photoCount = list.reduce((sum, memory) => sum + memory.memory_photos.length, 0)
      return [{ place, cover, count: list.length, photoCount, visibility }]
    })
  }, [memories.data, index, visitDates])

  const covers = useMemo(() => grouped.flatMap((group) => (group.cover ? [group.cover] : [])), [grouped])
  const urls = usePhotoUrls(covers)

  return useMemo(
    () =>
      grouped.map(({ place, cover, count, photoCount, visibility }) => ({
        placeId: place.id,
        lat: place.lat,
        lng: place.lng,
        name: place.name,
        count,
        photoCount,
        visibility,
        photo: cover ? (urls[thumbPathOf(cover.storage_path)] ?? urls[cover.storage_path] ?? null) : null,
      })),
    [grouped, urls],
  )
}

/**
 * Everyone's suggestions still on their way into LINKA, on the same local map
 * — at LINKA's approximate public point, with the approved public photo.
 * Read only on a local map (Community is not fetched before someone is there).
 */
function useSuggestionPins(onLocalMap: boolean): SuggestionPinData[] {
  const list = useCommunityList(onLocalMap)
  return useMemo(
    () =>
      (list.data ?? []).flatMap((s) =>
        s.status !== 'published' && s.public_latitude !== null && s.public_longitude !== null
          ? [{ id: s.id, name: s.name, lat: s.public_latitude, lng: s.public_longitude, photo: s.cover_path ? communityMediaUrl(s.cover_path) : null }]
          : [],
      ),
    [list.data],
  )
}
