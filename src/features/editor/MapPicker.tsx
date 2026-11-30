import { useMemo, useState, type MouseEvent } from 'react'

import { boundsOf, getDetailedLand } from '@/features/world/geo/atlas'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** How much of the world each step shows, in degrees of longitude. */
const SPANS = [40, 16, 6, 2, 0.75, 0.25]
const SADO = { lng: 138.39, lat: 38.05 }
const WIDTH = 300
const HEIGHT = 320

/**
 * Mark where a place is, by tapping a pencil map. Starts on Sado; zoom out to
 * reach anywhere. It marks the PLACE — the device's own position is never
 * asked for or used.
 */
export default function MapPicker({
  value,
  onChange,
}: {
  value: { lat: number; lng: number } | null
  onChange: (point: { lat: number; lng: number } | null) => void
}) {
  const t = useMemoryMessages().picker
  const [step, setStep] = useState(value ? 4 : 3)
  const [centre, setCentre] = useState(value ?? SADO)

  const span = SPANS[step]
  const k = Math.cos((centre.lat * Math.PI) / 180)
  const scale = WIDTH / (span * k)
  const project = (lng: number, lat: number) => ({ x: WIDTH / 2 + (lng - centre.lng) * k * scale, y: HEIGHT / 2 - (lat - centre.lat) * scale })

  const land = useMemo(() => getDetailedLand().map((ring) => ({ ring, box: boundsOf(ring) })), [])
  const halfLng = span / 2 + 0.5
  const halfLat = (HEIGHT / scale) / 2 + 0.5
  const paths = land
    .filter(({ box: [w, s, e, n] }) => e >= centre.lng - halfLng && w <= centre.lng + halfLng && n >= centre.lat - halfLat && s <= centre.lat + halfLat)
    .map(({ ring }) => {
      let d = ''
      for (let i = 0; i < ring.length; i += 2) {
        const { x, y } = project(ring[i], ring[i + 1])
        d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
      }
      return `${d}Z`
    })

  function pick(event: MouseEvent<SVGSVGElement>) {
    // Through the drawing's own transform: on a short screen it is cropped, not stretched.
    const screen = event.currentTarget.getScreenCTM()
    if (!screen) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse())
    const point = {
      lng: Number((centre.lng + (x - WIDTH / 2) / (k * scale)).toFixed(5)),
      lat: Number((centre.lat - (y - HEIGHT / 2) / scale).toFixed(5)),
    }
    if (Math.abs(point.lat) <= 85 && Math.abs(point.lng) <= 180) onChange(point)
  }

  function zoom(by: number) {
    setStep((s) => Math.min(SPANS.length - 1, Math.max(0, s + by)))
    if (value) setCentre(value)
  }

  const pin = value ? project(value.lng, value.lat) : null
  const button = 'flex size-11 items-center justify-center rounded-full bg-paper-lit/95 text-[1.2rem] leading-none text-graphite ring-1 ring-graphite/15 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40 disabled:opacity-35'

  return (
    <div className="relative overflow-hidden rounded-xl bg-mist ring-1 ring-graphite/10">
      <svg
        role="img"
        aria-label={t.mapLabel}
        data-picker-map
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block aspect-[300/320] max-h-[52dvh] w-full cursor-crosshair touch-manipulation"
        preserveAspectRatio="xMidYMid slice"
        onClick={pick}
      >
        {paths.map((d, i) => (
          <path key={i} d={d} fill="#fbf8f1" stroke="#6f6860" strokeWidth="0.8" strokeLinejoin="round" />
        ))}
        {pin && (
          <g transform={`translate(${pin.x} ${pin.y})`}>
            <circle r="9" fill="var(--color-meadow)" opacity="0.8" />
            <circle r="3.4" fill="#33302b" />
          </g>
        )}
      </svg>
      <div className="absolute right-2 top-2 flex flex-col gap-1.5">
        <button type="button" aria-label={t.zoomIn} disabled={step === SPANS.length - 1} onClick={() => zoom(1)} className={button}>＋</button>
        <button type="button" aria-label={t.zoomOut} disabled={step === 0} onClick={() => zoom(-1)} className={button}>−</button>
      </div>
      {value && (
        <button type="button" onClick={() => onChange(null)} className="absolute bottom-2 left-2 min-h-10 rounded-full bg-paper-lit/95 px-3 text-[0.72rem] text-graphite ring-1 ring-graphite/15">
          {t.clearPin}
        </button>
      )}
    </div>
  )
}
