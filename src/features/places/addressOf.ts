/**
 * The town a point is in, from the Geospatial Information Authority of
 * Japan's reverse geocoder (国土地理院, no key, no account). Used to offer a
 * name for a place a photo was taken at, which the person can change.
 *
 * Only the point leaves the device, rounded to about 100 m; nothing else
 * about the person or the photo is sent. Any failure simply yields null.
 */

const ENDPOINT = 'https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress'

/** Municipality codes for the island the app covers; elsewhere only the town is given. */
const MUNICIPALITIES: Record<string, string> = { '15224': '佐渡市' }

/** Steps out from the point, in degrees (about 250 m, 500 m, 1 km). */
const RINGS = [0.0025, 0.005, 0.01]
const DIRECTIONS = [
  [1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7],
] as const

/**
 * A photo on the shore or on a boat can be just off the coast, where the
 * geocoder has no town. Then the rings around it are tried, nearest first.
 */
export async function addressOf(point: { lat: number; lng: number }, signal?: AbortSignal): Promise<string | null> {
  const here = await lookUp(point, signal)
  if (here !== undefined) return here
  for (const step of RINGS) {
    const ring = await Promise.all(DIRECTIONS.map(([dy, dx]) => lookUp({ lat: point.lat + dy * step, lng: point.lng + dx * step }, signal)))
    const found = ring.find((name) => name !== undefined)
    if (found !== undefined) return found
    if (signal?.aborted) return null
  }
  return null
}

/** The name there; `undefined` when the point is not on land (or the lookup failed). */
async function lookUp(point: { lat: number; lng: number }, signal?: AbortSignal): Promise<string | null | undefined> {
  try {
    const url = `${ENDPOINT}?lat=${point.lat.toFixed(3)}&lon=${point.lng.toFixed(3)}`
    const response = await fetch(url, { signal })
    if (!response.ok) return undefined
    const body = (await response.json()) as { results?: { muniCd?: string; lv01Nm?: string } }
    if (!body.results) return undefined
    const town = body.results.lv01Nm?.trim()
    const city = MUNICIPALITIES[body.results.muniCd ?? '']
    if (!town || town === '－') return city ?? undefined
    return city ? `${city}${town}` : town
  } catch {
    return undefined
  }
}
