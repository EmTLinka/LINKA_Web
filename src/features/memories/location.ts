/**
 * Places suggested from where photographs say they were taken. Only ever a
 * suggestion the person confirms; never the device's own position, and never
 * anything worked out from what a picture shows.
 */
export type Point = { lat: number; lng: number }

/** A LINKA place is offered when a photo was taken this close to it. */
export const NEAR_LINKA_METRES = 3000
/** One's own places are smaller things. */
export const NEAR_MINE_METRES = 500
/** Photos farther apart than this were probably taken at different places. */
export const SPREAD_METRES = 1500

export function metresBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function nearest<P extends Point>(from: Point, places: readonly P[], within: number): { place: P; metres: number }[] {
  return places
    .map((place) => ({ place, metres: metresBetween(from, place) }))
    .filter((c) => c.metres <= within)
    .sort((a, b) => a.metres - b.metres)
}

/**
 * The photos grouped by where they were taken (each group within SPREAD_METRES
 * of its first photo), largest group first. Photos with no position are in none.
 * More than one group means the entry may be about more than one place.
 */
export function locationGroups<T extends { coords: Point | null }>(photos: readonly T[]): { at: Point; photos: T[] }[] {
  const groups: { at: Point; photos: T[] }[] = []
  for (const photo of photos) {
    if (!photo.coords) continue
    const group = groups.find((g) => metresBetween(g.at, photo.coords!) <= SPREAD_METRES)
    if (group) group.photos.push(photo)
    else groups.push({ at: photo.coords, photos: [photo] })
  }
  return groups.sort((a, b) => b.photos.length - a.photos.length)
}
