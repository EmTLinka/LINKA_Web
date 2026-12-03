import { cn } from '@/lib/cn'

/** Memories kept at one place, drawn as a single standing pin. Never a visit's green. */
export type MemoryPinData = {
  placeId: string
  lat: number
  lng: number
  name: string
  count: number
  /** A thumbnail URL, when one of the memories has a photo. */
  photo: string | null
  /** Every memory at this pin is public, or none of them is. */
  visibility: 'public' | 'private'
}

/**
 * A pin for memories the person kept at a place. It stands on the coordinate.
 * The land's green is painted from the snapshot — a Touch, or a journal entry
 * at a LINKA place — not from this pin. With a photo it is that photograph;
 * without one it is the pale green of "my memory".
 */
export default function MemoryPin({
  pin,
  at,
  shown,
  selected,
  label,
  onOpen,
}: {
  pin: MemoryPinData
  at: { x: number; y: number }
  shown: boolean
  selected: boolean
  label: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      onClick={(event) => {
        event.stopPropagation()
        onOpen()
      }}
      style={{ left: at.x, top: at.y }}
      className={cn(
        // The foot sits on the coordinate. The photograph stands above it.
        'absolute z-20 flex w-14 -translate-x-1/2 translate-y-[calc(-100%+0.3rem)] flex-col items-center outline-none transition-opacity duration-700 ease-calm focus-visible:ring-2 focus-visible:ring-graphite/40',
        shown ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
    >
      <span className="relative">
        <span
          aria-hidden
          className={cn(
            'block size-14 overflow-hidden rounded-full bg-white shadow-[0_8px_16px_-8px_rgba(51,48,43,0.55)] ring-2',
            selected ? 'ring-[#7ea374]' : pin.visibility === 'public' ? 'ring-[#5c8f62]' : 'ring-white',
          )}
        >
          {pin.photo ? (
            <img src={pin.photo} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          ) : (
            <span className="block size-full bg-[#d7ebc8]" />
          )}
        </span>
        {pin.count > 1 && (
          <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-graphite text-[0.62rem] font-medium tabular-nums text-paper-lit ring-2 ring-white">
            {pin.count}
          </span>
        )}
      </span>
      <span aria-hidden className="h-3.5 w-px bg-graphite/80" />
      <span aria-hidden className="relative size-2.5 rounded-full bg-white shadow-[0_0_0_0.5px_rgba(51,48,43,0.2),0_1px_3px_rgba(51,48,43,0.18)]">
        <span className="absolute left-1/2 top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-graphite" />
      </span>
    </button>
  )
}
