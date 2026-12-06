import { useEffect, useState } from 'react'

import TouchPointMark from '@/components/brand/TouchPointMark'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/cn'

/** How long LINKA rests on the sky before the app shows through. */
const HOLD_MS = 2200
const HOLD_REDUCED_MS = 1200
const FADE_MS = 500

/**
 * Mounted once over the whole app: shown only when LINKA is opened at `/`
 * (not a shared link, a Touch or a reload of a deeper page). The start screen
 * underneath sends the visitor on meanwhile, so the map is ready when the
 * sky fades away.
 */
export function EntrySplash() {
  const reduced = usePrefersReducedMotion()
  const [phase, setPhase] = useState<'off' | 'on' | 'leaving'>(() => (window.location.pathname === '/' ? 'on' : 'off'))

  useEffect(() => {
    if (phase === 'on') {
      const id = window.setTimeout(() => setPhase('leaving'), reduced ? HOLD_REDUCED_MS : HOLD_MS)
      return () => window.clearTimeout(id)
    }
    if (phase === 'leaving') {
      const id = window.setTimeout(() => setPhase('off'), reduced ? 0 : FADE_MS)
      return () => window.clearTimeout(id)
    }
  }, [phase, reduced])

  if (phase === 'off') return null
  return <BrandSplash leaving={phase === 'leaving'} onSkip={() => setPhase('leaving')} />
}

/** The line under the name (from the door entrance it closed). */
const SLOGAN = 'Touch the world. Make it yours.'

/**
 * The way into LINKA at `/`: the last frame of the old door entrance (removed
 * 2026-12-02) — warm paper, a pale sky at the top, :))) LINKA and its line
 * rising in. No door and no tap. It holds for a moment
 * and then lets the app in (`leaving` fades it away); a tap skips it.
 */
function BrandSplash({ leaving, onSkip }: { leaving: boolean; onSkip: () => void }) {
  const reduced = usePrefersReducedMotion()
  // The words arrive a frame after the sky, so they rise rather than appear.
  const [shown, setShown] = useState(reduced)
  useEffect(() => {
    if (reduced) return
    const frame = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(frame)
  }, [reduced])
  const words = (delay: number) => ({
    className: cn('transition-all duration-700 ease-calm motion-reduce:transition-none', shown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'),
    style: { transitionDelay: shown ? `${delay}ms` : '0ms' },
  })

  return (
    <div
      role="status"
      aria-label="LINKA"
      onClick={onSkip}
      className={cn(
        'fixed inset-0 z-[80] overflow-hidden bg-paper-lit transition-opacity duration-500 ease-calm motion-reduce:transition-none',
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100',
      )}
    >
      {/* As the door entrance ended: a pale sky at the top, two leaf contours at a whisper. */}
      <div aria-hidden className="absolute inset-x-0 top-0 h-[38%] bg-[linear-gradient(to_bottom,rgba(214,229,238,0.5)_0%,rgba(214,229,238,0)_100%)]" />
      <svg aria-hidden viewBox="0 0 400 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" focusable="false">
        <g className="ink-line" fill="none" stroke="#6f7d6b" strokeWidth="1.4" strokeLinecap="round" opacity="0.16">
          <path d="M-20 664 C22 626, 86 634, 118 678" />
          <path d="M296 700 C330 662, 392 666, 424 704" />
        </g>
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
        <div {...words(0)}>
          <TouchPointMark className="text-graphite-soft" />
        </div>
        <h1 {...words(180)} className={cn('mt-9 text-5xl font-light tracking-[0.2em] text-graphite sm:text-6xl', words(180).className)}>
          LINKA
        </h1>
        <p {...words(420)} className={cn('mt-9 text-base leading-relaxed text-graphite-soft', words(420).className)}>
          {SLOGAN}
        </p>
      </div>
    </div>
  )
}
