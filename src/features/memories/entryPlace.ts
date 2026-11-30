import type { JourneyEntry } from '@/data/journey'
import type { UserPlace } from '@/features/memories/extras'
import { REGIONS, areaAt, countryAt, worldHref, worldPathOf, type LngLat } from '@/features/world/geo/regions'

/**
 * Where a journal entry is, the same way for Moments, the map and Me:
 * a LINKA place, one of the person's own places, their own words, or not yet.
 */
export type EntryPlace = {
  /** `linka:<id>` or `mine:<id>` — what groups records on the map. Null without one. */
  key: string | null
  /** Only a confirmed point. An entry without one is never put on the map. */
  point: LngLat | null
}

export function entryPlaceOf(entry: JourneyEntry, mine: readonly UserPlace[]): EntryPlace {
  if (entry.place) return { key: `linka:${entry.place.id}`, point: { lat: entry.place.lat, lng: entry.place.lng } }
  const id = entry.kind === 'past' ? (entry.memory.user_place_id ?? null) : null
  const own = id ? mine.find((p) => p.id === id) : undefined
  if (!own) return { key: null, point: null }
  return {
    key: `mine:${own.id}`,
    point: own.latitude === null || own.longitude === null ? null : { lat: own.latitude, lng: own.longitude },
  }
}

/** The map, at the level that shows this entry, with its card open. */
export function mapHrefOf({ key, point }: EntryPlace): string | null {
  if (!key || !point) return null
  const path = worldPathOf(point)
  return `${worldHref(path)}${path.length ? '&' : '?'}memory=${encodeURIComponent(key)}`
}

/** For filtering: a region id, `elsewhere`, or `none` when the place is not set. */
export function areaIdOf({ point }: EntryPlace): string {
  if (!point) return 'none'
  const country = countryAt(REGIONS, point)
  const area = country ? areaAt(country.areas, point) : null
  return area?.id ?? 'elsewhere'
}
