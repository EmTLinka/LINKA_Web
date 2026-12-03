/** The Sado sketch's projection (a simple equirectangular view of the island). */
const WEST = 138.15
const EAST = 138.62
const NORTH = 38.36
const SOUTH = 37.78
const K = Math.cos((38.07 * Math.PI) / 180)

export const WIDTH = 300
export const HEIGHT = Math.round(((NORTH - SOUTH) / ((EAST - WEST) * K)) * WIDTH)

export const at = (lng: number, lat: number) => ({ x: ((lng - WEST) / (EAST - WEST)) * WIDTH, y: ((NORTH - lat) / (NORTH - SOUTH)) * HEIGHT })

/** True when a position falls inside the sketch, edges included. */
export function onSketch(lng: number, lat: number): boolean {
  return lng >= WEST && lng <= EAST && lat <= NORTH && lat >= SOUTH
}

/** The point under a tap, from its position as a fraction of the drawing (0–1). */
export const pointAt = (fx: number, fy: number) => ({ lng: WEST + fx * (EAST - WEST), lat: NORTH - fy * (NORTH - SOUTH) })

/**
 * The map point under a tap on the frame around the sketch.
 * The frame's padding is not part of the drawing, so the fraction is taken
 * from the SVG itself and held inside 0–1.
 */
export function pointOnSketch(event: { currentTarget: Element; clientX: number; clientY: number }): { lng: number; lat: number } | null {
  const svg = event.currentTarget.querySelector('svg')
  if (!svg) return null
  const box = svg.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return null
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return pointAt(clamp((event.clientX - box.left) / box.width), clamp((event.clientY - box.top) / box.height))
}
