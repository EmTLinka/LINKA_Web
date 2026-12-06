/**
 * How dark the green around a checkpoint is, on the globe and on a country.
 *
 * The count is logarithmic, then taken against the busiest checkpoint on the
 * map. The reference never drops below SATURATION, so one place with a single
 * touch stays a light green, and a place with far more touches stops at the
 * same leaf — it does not keep darkening. Overlap is handled by the map:
 * circles are painted lightest first, so a busier neighbour covers a quieter
 * one instead of the two transparencies adding past the leaf.
 */

/** Touches at which a checkpoint, if it is the busiest, reaches the darkest green. */
export const TOUCH_SATURATION = 8

const PALE = [0xd7, 0xe8, 0xd2] as const
const LEAF = [0x5d, 0x6e, 0x59] as const
/** Even one touch is already this far from paper toward the leaf. */
const FLOOR = 0.45

export type TouchFix = {
  touchpointId: string
  placeId: string
  lat: number | null
  lng: number | null
}

export type TouchCheckpoint = {
  id: string
  placeId: string
  lat: number
  lng: number
  touches: number
}

/** 0–1 shade for each count. The busiest is 1 once it reaches SATURATION. */
export function touchDepths(counts: readonly number[]): number[] {
  const heaviest = counts.reduce((max, count) => (count > max ? count : max), 0)
  const denom = Math.log1p(Math.max(heaviest, TOUCH_SATURATION))
  return counts.map((count) => (count <= 0 || denom === 0 ? 0 : Math.min(1, Math.log1p(count) / denom)))
}

/** Leaf green for a depth from `touchDepths`. Depth 1 is the leaf, never darker. */
export function neighbourhoodGreen(depth: number): string {
  const t = FLOOR + (1 - FLOOR) * Math.min(1, Math.max(0, depth))
  const channel = (index: number) => Math.round(PALE[index] + (LEAF[index] - PALE[index]) * t)
  return `#${channel(0).toString(16).padStart(2, '0')}${channel(1).toString(16).padStart(2, '0')}${channel(2).toString(16).padStart(2, '0')}`
}

/**
 * One green neighbourhood per Touch Point the user has recorded.
 * A point with no coordinates of its own sits on its place. A visited place
 * with no loaded touch row still gets a single light neighbourhood, so the
 * map is never coloured by a visit and then left blank.
 */
export function checkpointsFromFixes(
  fixes: readonly TouchFix[],
  places: readonly { id: string; lat: number; lng: number }[],
): TouchCheckpoint[] {
  const placeAt = new Map(places.map((place) => [place.id, place]))
  const grouped = new Map<string, TouchCheckpoint>()
  const placesWithAPoint = new Set<string>()

  for (const fix of fixes) {
    const place = placeAt.get(fix.placeId)
    if (!place) continue
    placesWithAPoint.add(place.id)
    const found = grouped.get(fix.touchpointId)
    if (found) {
      found.touches += 1
      continue
    }
    grouped.set(fix.touchpointId, {
      id: fix.touchpointId,
      placeId: place.id,
      lat: fix.lat ?? place.lat,
      lng: fix.lng ?? place.lng,
      touches: 1,
    })
  }

  for (const place of places) {
    if (placesWithAPoint.has(place.id)) continue
    grouped.set(`place:${place.id}`, {
      id: `place:${place.id}`,
      placeId: place.id,
      lat: place.lat,
      lng: place.lng,
      touches: 1,
    })
  }

  return [...grouped.values()]
}

/**
 * One light neighbourhood per LINKA place named in a journal entry.
 * A place that already has a touch keeps that touch's shade — the journal
 * does not add a second wash on top of it, and it is not a touch.
 */
export function memoryCheckpoints(
  places: readonly { id: string; lat: number; lng: number }[],
  coveredPlaceIds: ReadonlySet<string>,
): TouchCheckpoint[] {
  const seen = new Set<string>()
  const spots: TouchCheckpoint[] = []
  for (const place of places) {
    if (coveredPlaceIds.has(place.id) || seen.has(place.id)) continue
    seen.add(place.id)
    spots.push({
      id: `memory:${place.id}`,
      placeId: place.id,
      lat: place.lat,
      lng: place.lng,
      touches: 1,
    })
  }
  return spots
}

/**
 * One light neighbourhood per place the person suggested: they went there,
 * like a journal place, but it is not (yet) a LINKA place. At the mark they
 * set; none for a withdrawn suggestion, or for one that became a LINKA place
 * already coloured by a Touch or a journal entry. Two suggestions on almost
 * the same spot (a journal entry and its suggestion) colour it once.
 */
export function suggestionCheckpoints(
  suggestions: readonly { id: string; status: string; latitude: number | null; longitude: number | null; place_id: string | null }[],
  coveredPlaceIds: ReadonlySet<string>,
): TouchCheckpoint[] {
  const seen = new Set<string>()
  const spots: TouchCheckpoint[] = []
  for (const s of suggestions) {
    if (s.status === 'withdrawn' || s.latitude == null || s.longitude == null) continue
    if (s.place_id && coveredPlaceIds.has(s.place_id)) continue
    // About 100 m: the same mark saved twice is one spot.
    const cell = `${s.latitude.toFixed(3)},${s.longitude.toFixed(3)}`
    if (seen.has(cell)) continue
    seen.add(cell)
    spots.push({ id: `suggestion:${s.id}`, placeId: s.place_id ?? `suggestion:${s.id}`, lat: s.latitude, lng: s.longitude, touches: 1 })
  }
  return spots
}
