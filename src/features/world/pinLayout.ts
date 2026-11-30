/**
 * Where photo pins sit so none hides another, or another place's point. Each
 * pin prefers to stand just above its own point; failing that it tries the
 * sides and below; with no room at all it joins the nearest pin as a group.
 * Pure screen geometry — recomputed for every zoom level.
 */
export const PIN = 44

const OFFSETS: readonly (readonly [number, number])[] = [
  [0, -34],
  [36, -18],
  [-36, -18],
  [0, 36],
  [52, 8],
  [-52, 8],
]

export type PinInput = { key: string; x: number; y: number }

export type PlacedPin = {
  /** The first (most important) place of the group, then any that joined it. */
  keys: string[]
  /** The pin's centre. */
  x: number
  y: number
  /** The first place's own point on the map. */
  anchor: { x: number; y: number }
}

/** `points` in order of importance (most recent first). */
export function layoutPins(points: readonly PinInput[], bounds?: { width: number; height: number }): PlacedPin[] {
  const placed: PlacedPin[] = []
  for (const point of points) {
    const spot = OFFSETS.map(([dx, dy]) => ({ x: point.x + dx, y: point.y + dy })).find(
      (c) =>
        (!bounds || (c.x >= PIN / 2 && c.x <= bounds.width - PIN / 2 && c.y >= PIN / 2 && c.y <= bounds.height - PIN / 2)) &&
        placed.every((p) => Math.hypot(p.x - c.x, p.y - c.y) >= PIN + 2) &&
        points.every((o) => o.key === point.key || Math.hypot(o.x - c.x, o.y - c.y) >= PIN / 2),
    )
    if (spot) {
      placed.push({ keys: [point.key], x: spot.x, y: spot.y, anchor: { x: point.x, y: point.y } })
      continue
    }
    const nearest = placed.reduce<PlacedPin | null>(
      (best, p) => (!best || Math.hypot(p.anchor.x - point.x, p.anchor.y - point.y) < Math.hypot(best.anchor.x - point.x, best.anchor.y - point.y) ? p : best),
      null,
    )
    if (nearest && Math.hypot(nearest.anchor.x - point.x, nearest.anchor.y - point.y) < PIN * 2) nearest.keys.push(point.key)
    else placed.push({ keys: [point.key], x: point.x, y: point.y - 34, anchor: { x: point.x, y: point.y } })
  }
  return placed
}
