import { useMemo, useState } from 'react'

import { buildJourney, useMyMemories, useMyPlaces, useMyVisits, type JourneyEntry } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { orderedPhotos } from '@/features/journal/entry'
import { entryPlaceOf } from '@/features/memories/entryPlace'
import type { UserPlace } from '@/features/memories/extras'
import { thumbPathOf } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import type { LocalizedPlace } from '@/features/places/localize'
import type { MemoryPinData } from '@/features/world/components/MemoryPin'

export type MapPlace = MemoryPinData & {
  /** This place's records, newest visit first — the same rows Moments shows. */
  entries: readonly JourneyEntry[]
  linka: LocalizedPlace | null
  own: UserPlace | null
}

/**
 * The person's memories, gathered by place: one pin and one cover per place,
 * however many records it has. Records with no confirmed place have no pin.
 * Nothing here reads or writes presence: a memory never checks anyone in.
 */
export function useMapMemories(onMap: boolean): MapPlace[] {
  const { user } = useAuth()
  // Once asked for, kept: going back up to the globe and down again needs no new request.
  const [wanted, setWanted] = useState(false)
  if (onMap && user && !wanted) setWanted(true)
  const memories = useMyMemories(wanted)
  const visits = useMyVisits()
  const places = useMyPlaces(wanted)
  const { index } = usePlaces()

  const grouped = useMemo(() => {
    if (!wanted || !index || !memories.data) return []
    const mine = places.data ?? []
    const byKey = new Map<string, Omit<MapPlace, 'photo'> & { cover: JourneyEntry['memory'] }>()
    // Newest first, so a place's first record is its newest.
    for (const entry of buildJourney(index, visits.data ?? [], memories.data).entries) {
      const memory = entry.memory
      if (!memory || (entry.kind === 'visit' && !memory.note && !memory.mood && memory.memory_photos.length === 0)) continue
      const { key, point } = entryPlaceOf(entry, mine)
      if (!key || !point) continue
      const found = byKey.get(key)
      if (found) {
        found.entries = [...found.entries, entry]
        found.count += 1
        if (!found.cover && memory.memory_photos.length > 0) found.cover = memory
        continue
      }
      const own = entry.kind === 'past' ? (mine.find((p) => p.id === memory.user_place_id) ?? null) : null
      byKey.set(key, {
        key,
        lat: point.lat,
        lng: point.lng,
        name: entry.place?.name ?? own?.name ?? '',
        count: 1,
        entries: [entry],
        linka: entry.place,
        own,
        cover: memory.memory_photos.length > 0 ? memory : null,
      })
    }
    return [...byKey.values()]
  }, [wanted, index, memories.data, visits.data, places.data])

  const covers = useMemo(() => grouped.flatMap((g) => (g.cover ? [orderedPhotos(g.cover)[0]] : [])), [grouped])
  const urls = usePhotoUrls(covers)

  return useMemo(
    () =>
      grouped.map(({ cover, ...place }) => {
        const photo = cover ? orderedPhotos(cover)[0] : null
        return { ...place, photo: photo ? (urls[thumbPathOf(photo.storage_path)] ?? urls[photo.storage_path] ?? null) : null }
      }),
    [grouped, urls],
  )
}
