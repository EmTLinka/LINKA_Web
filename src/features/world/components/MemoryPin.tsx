import { PIN, type PlacedPin } from '@/features/world/pinLayout'
import { cn } from '@/lib/cn'

/** One place's memories on the map: one cover, however many records. Never a visit. */
export type MemoryPinData = {
  /** `linka:<place id>` or `mine:<own place id>`. */
  key: string
  lat: number
  lng: number
  name: string
  count: number
  /** A thumbnail URL of the newest cover, when there is a photo. */
  photo: string | null
}

/**
 * The cover photograph in a round frame, standing over its place with a thin
 * stem to the point. A badge counts several records at one place; a group of
 * places too close to show apart says how many.
 */
export default function MemoryPin({
  pin,
  placed,
  shown,
  label,
  selected,
  onOpen,
}: {
  pin: MemoryPinData
  placed: PlacedPin
  shown: boolean
  label: string
  selected: boolean
  onOpen: () => void
}) {
  const group = placed.keys.length > 1
  const { anchor, x, y } = placed
  const badge = group ? `+${placed.keys.length - 1}` : pin.count > 1 ? String(pin.count) : null

  return (
    <>
      <svg aria-hidden className={cn('pointer-events-none absolute left-0 top-0 size-px overflow-visible transition-opacity duration-700', shown ? 'opacity-100 delay-500' : 'opacity-0')}>
        <line x1={x} y1={y} x2={anchor.x} y2={anchor.y} stroke="#33302b" strokeOpacity="0.45" strokeWidth="1" />
        <circle cx={anchor.x} cy={anchor.y} r="3.5" fill="#33302b" />
      </svg>
      <button
        type="button"
        data-memory-pin={pin.key}
        aria-label={label}
        aria-pressed={selected}
        onClick={onOpen}
        style={{ left: x - PIN / 2, top: y - PIN / 2, width: PIN, height: PIN }}
        className={cn(
          'absolute rounded-full bg-paper-lit p-[2px] shadow-[0_1px_2px_rgba(51,48,43,0.2),0_8px_16px_-8px_rgba(51,48,43,0.55)] outline-none transition-[opacity,scale] duration-700 ease-calm focus-visible:ring-2 focus-visible:ring-graphite/50',
          selected && 'z-10 scale-110 ring-2 ring-graphite/60',
          shown ? 'opacity-100 delay-500' : 'pointer-events-none opacity-0',
        )}
      >
        {pin.photo ? (
          <img src={pin.photo} alt="" loading="lazy" decoding="async" className="block size-full rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex size-full items-center justify-center rounded-full bg-meadow text-[0.9rem] text-graphite">✎</span>
        )}
        {badge && (
          <span aria-hidden className="absolute -right-1 -top-1 flex h-[1.15rem] min-w-[1.15rem] items-center justify-center rounded-full bg-graphite px-1 text-[0.58rem] tabular-nums text-paper-lit">
            {badge}
          </span>
        )}
      </button>
    </>
  )
}
