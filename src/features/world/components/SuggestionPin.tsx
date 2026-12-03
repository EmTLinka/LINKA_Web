import { cn } from '@/lib/cn'

/** A place someone suggested in Community, on the map everyone is drawing together. */
export type SuggestionPinData = {
  id: string
  name: string
  lat: number
  lng: number
  /** The approved public photo, when there is one. */
  photo: string | null
}

/** The pin's size, px: smaller than a memory's print, so one's own memories stay first. */
const SIZE = 30

/**
 * Someone else's suggestion: a small round photograph in the same rust,
 * hand-drawn ring that Community uses for a suggestion, at LINKA's
 * approximate point (never the proposer's own). They arrive one after
 * another when the island resolves — others adding to the same map.
 */
export default function SuggestionPin({
  pin,
  at,
  order,
  shown,
  label,
  onOpen,
}: {
  pin: SuggestionPinData
  at: { x: number; y: number }
  /** Place in the arrival sequence. */
  order: number
  shown: boolean
  label: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        onOpen()
      }}
      style={{
        left: at.x - SIZE / 2,
        top: at.y - SIZE / 2,
        width: SIZE,
        height: SIZE,
        animation: shown ? `linka-print-drop 700ms var(--ease-calm) ${1400 + order * 160}ms both` : undefined,
      }}
      className={cn('absolute z-10 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-graphite/40', !shown && 'pointer-events-none opacity-0')}
    >
      <span className="absolute inset-[3px] overflow-hidden rounded-full bg-[#f3ece2] shadow-[0_1px_3px_rgba(62,52,40,0.25)]">
        {pin.photo ? (
          <img src={pin.photo} alt="" loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-[0.55rem] text-[#a4543a]">？</span>
        )}
      </span>
      <svg aria-hidden viewBox="0 0 30 30" className="absolute inset-0 size-full overflow-visible">
        <path d="M3.6 15.6a11.4 11.2 0 1 0 3.6 -8.4" fill="none" stroke="#a4543a" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="5 2.2" opacity="0.9" />
      </svg>
    </button>
  )
}
