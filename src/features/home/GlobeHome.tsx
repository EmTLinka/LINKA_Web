import { Link } from 'react-router-dom'

import MemoryDraftNotice from '@/features/memories/MemoryDraftNotice'
import TayoriTeaser from '@/features/tayori/TayoriTeaser'
import { useMessages } from '@/lib/i18n/useMessages'
import { CommunityScreen, PastMemoryScreen } from '@/routes/lazyScreens'

/**
 * The three ways on, resting over the globe. The line of type sits under the logo.
 */
export default function GlobeHome({ onSeeSado }: { onSeeSado: () => void }) {
  const t = useMessages().home
  const button =
    'pointer-events-auto flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-[0.95rem] tracking-[0.12em] outline-none focus-visible:ring-2 focus-visible:ring-graphite/50'

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <div className="absolute inset-x-0 bottom-[max(6.75rem,16%)] flex translate-y-[50px] justify-center px-6">
        <div className="flex w-full max-w-[16.5rem] flex-col items-center gap-2.5">
          <MemoryDraftNotice variant="overlay" />
          <TayoriTeaser variant="direct" className="mb-1 w-full" />
          <button type="button" onClick={onSeeSado} className={`${button} bg-graphite text-paper-lit shadow-[0_10px_22px_-14px_rgba(51,48,43,0.85)]`}>
            {t.seeSado} <span aria-hidden>→</span>
          </button>
          <Link
            to="/moments/new"
            onPointerEnter={PastMemoryScreen.warm}
            onTouchStart={PastMemoryScreen.warm}
            onFocus={PastMemoryScreen.warm}
            className={`${button} bg-paper-lit/90 text-graphite shadow-[0_8px_18px_-14px_rgba(51,48,43,0.55)] ring-1 ring-graphite/15 backdrop-blur-sm`}
          >
            <svg aria-hidden viewBox="0 0 22 18" className="h-[1.05rem] w-5">
              <path d="M1.5 4.5h4L7.2 2h7.6l1.7 2.5h4v11.5h-19z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              <circle cx="11" cy="10" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            {t.addMemory}
          </Link>
          <Link
            to="/community"
            onPointerEnter={CommunityScreen.warm}
            onTouchStart={CommunityScreen.warm}
            onFocus={CommunityScreen.warm}
            className="pointer-events-auto mt-0.5 inline-flex min-h-11 items-center px-3 text-[0.78rem] tracking-[0.08em] text-graphite-soft outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
          >
            {t.discoveries} <span aria-hidden>›</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
