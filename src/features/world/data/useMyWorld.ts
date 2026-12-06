import { useMemo } from 'react'

import { useAuth } from '@/features/auth/useAuth'
import type { LocalizedPlace } from '@/features/places/localize'
import {
  EMPTY_WORLD,
  NO_DISCOVERY,
  type DiscoveryPlace,
  type WorldPlace,
  type WorldSnapshot,
} from '@/features/world/model/types'
import { regionProgress, useJourneyModel, useMySuggestions, useMyTouchFixes, type Journey, type RegionProgress, type SuggestionRow } from '@/data/journey'
import { checkpointsFromFixes, memoryCheckpoints, suggestionCheckpoints } from '@/features/world/touchDepth'
import { regionOf, type PlaceIndex } from '@/data/places'
import { useLocale } from '@/lib/i18n/LocaleContext'

export type MyWorldData = {
  snapshot: WorldSnapshot
  discovery: readonly DiscoveryPlace[]
  /** False until the places (and, signed in, the user's journey) have arrived. */
  ready: boolean
  error: unknown
}

/**
 * The world as this person has lived it — the only source production `/home`
 * reads.
 *
 * Published places are the geography anyone can discover. Colour comes from
 * the user's verified visits, from a journal entry that names a LINKA
 * place, and from a place they suggested (they went there) — one light
 * neighbourhood each, not a Touch, and not region progress.
 * How dark a Touch Point is comes from how many times it was recorded.
 * A guest sees the whole geography and no colour.
 */
export function useMyWorld(): MyWorldData {
  const { user, loading: authLoading } = useAuth()
  const { locale } = useLocale()
  // Touch colour needs visits and the touch counts. Journal colour arrives
  // with journey.past and is painted on the next worldOf; it does not hold the map.
  const { journey, index, error } = useJourneyModel()
  const touches = useMyTouchFixes()
  // Like journal colour: painted when it arrives, never holding the map.
  const suggestions = useMySuggestions()
  const signedIn = Boolean(user)

  return useMemo(() => {
    const touchesSettled = touches.data !== undefined || touches.error != null
    const ready = !authLoading && index !== null && (!signedIn || (journey !== null && touchesSettled))
    if (!ready) return { snapshot: EMPTY_WORLD, discovery: NO_DISCOVERY, ready: false, error }

    const snapshot = journey ? worldOf(journey, touches.data ?? [], suggestions.data ?? []) : EMPTY_WORLD
    // Every discoverable place, visited or not: MyWorld draws only the unvisited
    // ones as ○, but a visited place's card opens the same sheet.
    const discovery = index.all
      .filter((p) => p.discoverable)
      // Progress is personal: a guest has explored nothing, so none is shown.
      .map((p) => toDiscovery(p, index, journey ? regionProgress(p, index, journey.verified.placeIds, locale) : null, locale))

    return { snapshot, discovery, ready: true, error: null }
  }, [authLoading, index, signedIn, journey, touches.data, touches.error, suggestions.data, locale, error])
}

/**
 * One :))) per verified place. Green is one neighbourhood per Touch Point,
 * plus one light one per journal place that has not been touched, and per
 * place the person suggested.
 */
function worldOf(journey: Journey, fixes: Parameters<typeof checkpointsFromFixes>[0], suggestions: readonly SuggestionRow[]): WorldSnapshot {
  const places: WorldPlace[] = []
  // In the order the places were first reached — the order the map has always
  // drawn them in (where marks overlap, the later one lies on top).
  const firsts = [...journey.verified.firstVisit].sort(([, a], [, b]) => a.first_touched_at.localeCompare(b.first_touched_at))
  for (const [placeId, first] of firsts) {
    const place = journey.visits.find((entry) => entry.place.id === placeId)!.place
    places.push({
      id: place.id,
      name: place.name,
      nameLatin: place.nameLatin,
      locality: place.locality,
      lat: place.lat,
      lng: place.lng,
      firstTouchedAt: first.first_touched_at,
      lastTouchedAt: journey.verified.lastVisit.get(placeId)!.last_touched_at,
      firstTouchedOn: first.local_date,
    })
  }
  const touchPoints = checkpointsFromFixes(fixes, places)
  const remembered = memoryCheckpoints(
    journey.past.flatMap((entry) => (entry.place ? [{ id: entry.place.id, lat: entry.place.lat, lng: entry.place.lng }] : [])),
    new Set(touchPoints.map((point) => point.placeId)),
  ).map((point) => ({ ...point, source: 'memory' as const }))
  const suggested = suggestionCheckpoints(
    suggestions,
    new Set([...touchPoints, ...remembered].map((point) => point.placeId)),
  ).map((point) => ({ ...point, source: 'memory' as const }))
  if (places.length === 0 && touchPoints.length === 0 && remembered.length === 0 && suggested.length === 0) return EMPTY_WORLD
  return {
    places,
    recentPlaceId: journey.verified.latest?.place_id ?? null,
    checkpoints: [...touchPoints, ...remembered, ...suggested],
  }
}

function toDiscovery(place: LocalizedPlace, index: PlaceIndex, progress: RegionProgress, locale: string): DiscoveryPlace {
  const region = regionOf(place, index)
  return {
    id: place.id,
    slug: place.slug,
    name: place.name,
    nameLatin: place.nameLatin,
    lat: place.lat,
    lng: place.lng,
    labelSide: place.labelSide,
    locality: place.locality,
    summary: place.summary,
    practical: place.practical,
    officialUrl: place.officialUrl,
    sources: place.sources,
    image: null,
    hero: place.hero,
    regionId: place.parentId,
    regionName: region ? (locale === 'en' ? region.nameLatin : region.name) : null,
    progress,
    activities: [],
  }
}
