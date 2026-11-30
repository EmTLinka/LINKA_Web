import { Link } from 'react-router-dom'

import LinkaLogo from '@/components/brand/LinkaLogo'
import type { SaveOutcome } from '@/features/editor/saveMemory'
import { worldHref, type WorldPath } from '@/features/world/geo/regions'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** "One more, in your Sado." — and the three ways on. */
export default function SaveSuccess({
  outcome,
  mapPlace,
  sado,
  laterCount,
  onAgain,
}: {
  outcome: SaveOutcome
  mapPlace: { key: string; path: WorldPath } | null
  sado: boolean
  laterCount: number
  onAgain: () => void
}) {
  const t = useMemoryMessages().success
  const button = 'flex min-h-12 w-full items-center justify-center rounded-full text-[0.88rem] outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
  return (
    <div role="status" className="flex flex-col items-center pt-14 text-center animate-[linka-fade-in_500ms_ease-out_both] motion-reduce:animate-none">
      <LinkaLogo animate className="h-12" />
      <p className="mt-8 text-[1.35rem] font-light leading-relaxed tracking-[0.06em]">{sado ? t.sado : t.other}</p>
      {!mapPlace && <p className="mt-3 text-[0.78rem] text-graphite-soft">{t.pendingPlace}</p>}
      {outcome.sharePending && <p className="mt-3 text-[0.78rem] text-graphite-soft">{t.sharePending}</p>}
      {outcome.proposal === 'sent' && <p className="mt-2 text-[0.78rem] text-graphite-soft">{t.proposalSent}</p>}
      {(outcome.proposal === 'failed' || outcome.proposal === 'limited') && <p role="alert" className="mt-2 text-[0.78rem] text-[#a0442c]">{t.proposalFailed}</p>}
      <div className="mt-10 w-full max-w-xs space-y-2.5">
        {mapPlace && (
          <Link
            to={`${worldHref(mapPlace.path)}${mapPlace.path.length ? '&' : '?'}memory=${encodeURIComponent(mapPlace.key)}`}
            className={`${button} bg-graphite text-paper-lit`}
          >
            {t.viewMap}
          </Link>
        )}
        <Link to={`/moments/${outcome.memory.id}`} className={`${button} ${mapPlace ? 'ring-1 ring-graphite/25' : 'bg-graphite text-paper-lit'}`}>
          {t.viewMemory}
        </Link>
        <button type="button" onClick={onAgain} className={`${button} ring-1 ring-graphite/25`}>
          {laterCount > 0 ? t.addLater(laterCount) : t.addAnother}
        </button>
      </div>
    </div>
  )
}
