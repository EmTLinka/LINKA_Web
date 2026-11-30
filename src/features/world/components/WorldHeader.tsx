import type { ReactNode } from 'react'

import BrandHeader from '@/components/ui/BrandHeader'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher'
import type { WorldLocation } from '@/features/world/geo/atlas'
import { regionSecondName } from '@/features/world/regionName'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

type WorldHeaderProps = {
  location: WorldLocation
  isQuiet: boolean
  onBack: () => void
  /** Home: the logo and its headline. (The dev preview keeps the plain title.) */
  home?: boolean
}

/**
 * Where you are, and the way back up.
 *
 * The world level carries the LINKA logo and Home's headline. Below it, each
 * level names itself under a quiet way back to the level above; Sado is the
 * person's own. The headers cross-fade rather than slide: the camera is
 * already doing the moving.
 */
export default function WorldHeader({ location, isQuiet, onBack, home = false }: WorldHeaderProps) {
  const copy = useMessages()
  const t = useMemoryMessages().home
  const country = location.level === 0 ? null : location.country
  const area = location.level === 2 ? location.area : null
  const sado = area?.id === 'sado'

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
      {home ? <BrandHeader /> : <div className="flex min-h-11 justify-end"><LanguageSwitcher /></div>}
      {/* Only on the world itself: hidden by style alone, it was seen over the country's name. */}
      {location.level === 0 && (
      <Layer shown>
        {home ? (
          <h1 className="px-2 pt-[min(2.2rem,4dvh)] text-[1.75rem] font-light leading-[1.55] tracking-[0.1em] text-graphite">
            {t.headline.map((line) => <span key={line} className="block">{line}</span>)}
          </h1>
        ) : (
          <h1 className="text-[0.7rem] font-normal uppercase tracking-[0.26em] text-graphite-soft">{copy.world.title}</h1>
        )}
        {isQuiet && !home && <p className="mt-3 text-[0.8rem] font-light tracking-wide text-graphite-faint">{copy.world.quiet}</p>}
      </Layer>
      )}

      {country && (
        <Layer key={area ? `${country.id}/${area.id}` : country.id} shown absolute>
          <button
            type="button"
            onClick={onBack}
            aria-label={copy.a11y.backTo(area ? country.nameLatin : copy.world.title)}
            className="pointer-events-auto -ml-2 flex min-h-11 items-center gap-2 rounded-lg px-2 text-[0.64rem] uppercase tracking-[0.22em] text-graphite-soft outline-none focus-visible:ring-1 focus-visible:ring-graphite/30"
          >
            <svg aria-hidden viewBox="0 0 6 10" focusable="false" className="h-2 w-1.5">
              <path d="M5 1L1 5l4 4" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {area ? (
              <span>
                <span className="normal-case tracking-[0.14em]">{country.name}</span> {regionSecondName(country, copy)}
              </span>
            ) : (
              copy.world.title
            )}
          </button>

          <h1 className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-[1.6rem] font-light leading-tight tracking-[0.1em] text-graphite">{sado ? t.mySado : (area ?? country).name}</span>
            {!sado && <span className="text-[0.62rem] uppercase tracking-[0.28em] text-graphite-soft">{regionSecondName(area ?? country, copy)}</span>}
          </h1>
          {sado && <p className="mt-1 max-w-[62%] text-[0.72rem] font-light leading-snug tracking-[0.06em] text-graphite-soft">{t.mySadoLead}</p>}
        </Layer>
      )}
    </header>
  )
}

function Layer({ shown, absolute = false, children }: { shown: boolean; absolute?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'transition-opacity duration-500 ease-calm',
        // A level's header arrives once the camera is most of the way there.
        absolute &&
          'absolute inset-x-5 top-[calc(max(1rem,env(safe-area-inset-top))+3rem)] animate-[linka-fade-in_900ms_var(--ease-calm)_600ms_both] motion-reduce:animate-none',
        shown ? 'opacity-100' : 'invisible opacity-0',
      )}
    >
      {children}
    </div>
  )
}
