import { Link } from 'react-router-dom'

import { useAuth } from '@/features/auth/useAuth'
import { discardMemoryDraft } from '@/features/memories/draft'
import { useMemoryDraft } from '@/features/memories/useMemoryDraft'
import { useMessages } from '@/lib/i18n/useMessages'
import { PastMemoryScreen } from '@/routes/lazyScreens'

/**
 * A reminder that an unfinished memory is still on this device.
 * `overlay` sits on the globe and stays small. `page` is a row in the journal.
 */
export default function MemoryDraftNotice({ variant }: { variant: 'overlay' | 'page' }) {
  const draftCopy = useMessages().draft
  const { user } = useAuth()
  const draft = useMemoryDraft(user?.id ?? null)
  if (!draft || !user) return null

  const continueLink = (
    <Link
      to="/moments/new"
      onPointerEnter={PastMemoryScreen.warm}
      onTouchStart={PastMemoryScreen.warm}
      onFocus={PastMemoryScreen.warm}
      className={
        variant === 'overlay'
          ? 'mt-0.5 inline-flex min-h-7 items-center text-[0.72rem] leading-none text-graphite underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
          : 'inline-flex min-h-11 shrink-0 items-center text-[0.78rem] text-graphite underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
      }
    >
      {draftCopy.continue}
    </Link>
  )

  const dismiss = (
    <button
      type="button"
      onClick={() => discardMemoryDraft(user.id)}
      aria-label={draftCopy.dismiss}
      className={
        variant === 'overlay'
          ? 'absolute right-0.5 top-0.5 flex size-6 items-center justify-center rounded-full text-[0.75rem] leading-none text-graphite-soft outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
          : 'flex size-11 shrink-0 items-center justify-center rounded-full text-[1rem] leading-none text-graphite-soft outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
      }
    >
      ×
    </button>
  )

  if (variant === 'overlay') {
    return (
      <div className="pointer-events-auto relative w-full rounded-xl bg-paper-lit/90 px-2.5 py-1.5 text-center shadow-[0_8px_18px_-14px_rgba(51,48,43,0.55)] ring-1 ring-graphite/15 backdrop-blur-sm">
        {dismiss}
        <p className="px-4 text-[0.72rem] leading-snug text-graphite">{draftCopy.notice}</p>
        {continueLink}
      </div>
    )
  }

  return (
    <div className="mt-5 flex items-center gap-1 rounded-2xl bg-white py-1 pl-4 pr-1 ring-1 ring-graphite/10">
      <p className="min-w-0 flex-1 text-[0.84rem] leading-snug text-graphite">{draftCopy.notice}</p>
      {continueLink}
      {dismiss}
    </div>
  )
}
