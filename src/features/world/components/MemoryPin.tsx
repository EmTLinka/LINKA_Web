import type { CSSProperties } from 'react'

import { cn } from '@/lib/cn'

/** Memories kept at one place, drawn as one small taped print beside it. Never a visit's mark. */
export type MemoryPinData = {
  placeId: string
  lat: number
  lng: number
  name: string
  count: number
  /** How many photographs the memories here hold: two or more lie as a small stack. */
  photoCount: number
  /** A thumbnail URL, when one of the memories has a photo. */
  photo: string | null
  /** Every memory at this pin is public, or none of them is. */
  visibility: 'public' | 'private'
}

/** The print's edge, px — small enough that the map stays the hero. */
const EDGE = 38
/** The prints behind the first: only their edges show. */
const MAX_BEHIND = 2
/** The screen's top band, where the header's controls are. */
const HEADER_ROOM = 120

/**
 * Memories at a place, as a photograph taped to the drawn map beside it: a
 * small square print with a warm border, a strip of washi tape across its top
 * and a slight tilt. Several photographs lie as a stack — the first on top,
 * the others showing only a sliver of edge. The place's own mark and name
 * stay visible; the land's colour comes from the snapshot, not from this.
 */
export default function MemoryPin({
  pin,
  at,
  side,
  shown,
  fresh = false,
  selected,
  label,
  onOpen,
}: {
  pin: MemoryPinData
  /** The place on screen. */
  at: { x: number; y: number }
  /** Which side of the place the print rests on — away from its name and the screen edge. */
  side: 'left' | 'right'
  shown: boolean
  /** Just saved: laid on the map as its place's colour spreads, with a small drop. */
  fresh?: boolean
  selected: boolean
  label: string
  onOpen: () => void
}) {
  const tilt = tiltOf(pin.placeId, side)
  const behind = Math.min(Math.max(pin.photoCount - 1, 0), MAX_BEHIND)
  const outer = EDGE + 6
  // Up and to one side of the place, so its mark and name stay readable.
  const left = side === 'right' ? at.x + 10 : at.x - outer - 10
  // Near the top of the screen the header's controls sit there: hang below instead.
  const top = at.y - outer - 8 < HEADER_ROOM ? at.y + 10 : at.y - outer - 8

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onOpen()
      }}
      style={{
        left,
        top,
        width: outer,
        height: outer,
        rotate: `${tilt}deg`,
        // In step with the wash spreading from its place (LocalMap: from 450 ms).
        animation: fresh && shown ? 'linka-print-drop 900ms var(--ease-calm) 1700ms both' : undefined,
      }}
      className={cn(
        'absolute z-20 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40',
        fresh && shown
          ? ''
          : cn(
              'transition-[opacity,translate,scale] duration-700 ease-calm',
              shown ? 'translate-y-0 opacity-100 delay-[1800ms]' : 'pointer-events-none translate-y-1 opacity-0',
            ),
        !shown && 'pointer-events-none',
        selected ? 'scale-110' : 'scale-100',
      )}
    >
      {/* The prints underneath: a sliver of each, fanned a little. */}
      {Array.from({ length: behind }, (_, i) => (
        <span key={i} aria-hidden className={cn(PRINT, 'bg-[#f1ebdf]')} style={underneath(i, side)} />
      ))}

      <span aria-hidden className={cn(PRINT, 'p-[3px]', selected && 'ring-2 ring-[#7ea374]')}>
        {pin.photo ? (
          <img src={pin.photo} alt="" loading="lazy" decoding="async" draggable={false} className="block size-full object-cover saturate-[0.92]" />
        ) : (
          <span className="flex size-full items-center justify-center bg-[#dfe9d6] text-[0.8rem] text-graphite-soft">✎</span>
        )}
      </span>

      {/* Washi tape across the top. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-1.5 left-1/2 block h-3 w-7 -translate-x-1/2"
        style={{
          rotate: `${-tilt * 1.6}deg`,
          background: 'repeating-linear-gradient(90deg, rgba(240,214,140,0.72) 0 5px, rgba(240,214,140,0.58) 5px 7px)',
          clipPath: 'polygon(3% 14%, 9% 0, 16% 12%, 88% 4%, 95% 0, 100% 18%, 97% 86%, 92% 100%, 85% 90%, 12% 96%, 5% 100%, 0 82%)',
        }}
      />

      {pin.count > 1 && (
        <span
          aria-hidden
          className="absolute -right-1.5 -top-1.5 flex size-[1.1rem] items-center justify-center rounded-full bg-graphite text-[0.56rem] font-medium tabular-nums text-paper-lit ring-[1.5px] ring-[#fbf8f1]"
          style={{ rotate: `${-tilt}deg` }}
        >
          {pin.count}
        </span>
      )}
    </button>
  )
}

const PRINT =
  'absolute inset-0 block rounded-[2px] bg-[#fbf8f1] shadow-[0_0_0_0.5px_rgba(51,48,43,0.1),0_1px_2px_rgba(62,52,40,0.12),0_6px_12px_-6px_rgba(62,52,40,0.34)]'

/** Each print further down sits a little lower, further out and turned more. */
function underneath(i: number, side: 'left' | 'right'): CSSProperties {
  const away = side === 'right' ? 1 : -1
  return { translate: `${away * (4 + i * 3)}px ${1 + i * 2}px`, rotate: `${away * (7 + i * 5)}deg` }
}

/** One to three degrees, leaning with the side it rests on, stable per place. */
function tiltOf(seed: string, side: 'left' | 'right'): number {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0
  const magnitude = 1 + (Math.abs(hash) % 21) / 10
  return side === 'left' ? -magnitude : magnitude
}
