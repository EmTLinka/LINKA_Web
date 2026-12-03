import { onSketch } from '../community/components/sketchProjection.ts'

export type PinPoint = { lng: number; lat: number }

export type ProposalFix = { coords: { lat: number; lng: number } | null }

/**
 * Where a photo can place the mark. The first photo already on the island.
 * No photo, no position, or a position off the island leaves the map empty
 * so the person can tap their own mark.
 */
export function proposalAnchor(fixes: readonly ProposalFix[]): PinPoint | null {
  for (const fix of fixes) {
    if (fix.coords && onSketch(fix.coords.lng, fix.coords.lat)) return { lng: fix.coords.lng, lat: fix.coords.lat }
  }
  return null
}
