/**
 * Which Touch Points a set of photos might have been taken at, in time order.
 *
 * Each photo may match its four nearest checkpoints within 20 km, so more
 * than one order is possible. Those orders are the candidates, most likely
 * first. Two photos in a row at the same checkpoint are one stop. A photo
 * with nothing within 20 km is left out of the order.
 */

/** A photo is only matched to a checkpoint inside this straight-line distance. */
export const POSSIBLE_METRES = 20_000
/** How many nearest checkpoints inside that distance one photo may use. */
const MAX_NEAR = 4
/** Partial orders kept while the next photo is added. */
const BEAM = 8
const MAX_CANDIDATES = 5

export type Coordinates = { lat: number; lng: number }

export type Checkpoint = Coordinates & { id: string; name: string }

export type CheckpointDistance = { checkpoint: Checkpoint; metres: number }

export type SequenceCandidate = {
  ids: readonly string[]
  names: readonly string[]
  /** Sum of each photo's distance to the checkpoint it was assigned. Lower is more likely. */
  metres: number
}

export type TimedFix = { takenAt: string | null; coords: Coordinates }

/** Every checkpoint, nearest first. */
export function distancesToCheckpoints(coords: Coordinates, checkpoints: readonly Checkpoint[]): CheckpointDistance[] {
  return checkpoints
    .map((checkpoint) => ({ checkpoint, metres: straightLineMeters(coords, checkpoint) }))
    .sort((a, b) => a.metres - b.metres)
}

/**
 * Possible checkpoint orders for these photos. Photos with a clock time go
 * first, earliest first; photos without one keep the order they were given.
 */
export function checkpointSequences(photos: readonly TimedFix[], checkpoints: readonly Checkpoint[]): SequenceCandidate[] {
  const ordered = orderByTime(photos)
  const options = ordered
    .map((photo) => distancesToCheckpoints(photo.coords, checkpoints).filter((row) => row.metres <= POSSIBLE_METRES).slice(0, MAX_NEAR))
    .filter((rows) => rows.length > 0)
  if (options.length === 0) return []

  type Partial = { ids: string[]; score: number; last: string | null }
  let beam: Partial[] = [{ ids: [], score: 0, last: null }]
  for (const choices of options) {
    const next: Partial[] = []
    for (const path of beam) {
      for (const choice of choices) {
        const same = choice.checkpoint.id === path.last
        next.push({
          ids: same ? path.ids : [...path.ids, choice.checkpoint.id],
          score: path.score + choice.metres,
          last: choice.checkpoint.id,
        })
      }
    }
    const best = new Map<string, Partial>()
    for (const path of next) {
      const key = path.ids.join('\0')
      const prev = best.get(key)
      if (!prev || path.score < prev.score) best.set(key, path)
    }
    beam = [...best.values()].sort((a, b) => a.score - b.score).slice(0, BEAM)
  }

  const nameOf = new Map(checkpoints.map((checkpoint) => [checkpoint.id, checkpoint.name]))
  return beam
    .filter((path) => path.ids.length > 0)
    .slice(0, MAX_CANDIDATES)
    .map((path) => ({
      ids: path.ids,
      names: path.ids.map((id) => nameOf.get(id) ?? id),
      metres: path.score,
    }))
}

/** Great-circle metres. The same measure as `straightLineMeters` in places/nearby. */
function straightLineMeters(a: Coordinates, b: Coordinates): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function orderByTime(photos: readonly TimedFix[]): TimedFix[] {
  return photos
    .map((photo, index) => ({ photo, index }))
    .sort((a, b) => {
      if (a.photo.takenAt && b.photo.takenAt) return a.photo.takenAt.localeCompare(b.photo.takenAt) || a.index - b.index
      if (a.photo.takenAt) return -1
      if (b.photo.takenAt) return 1
      return a.index - b.index
    })
    .map(({ photo }) => photo)
}
