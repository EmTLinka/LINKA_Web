import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { useAuth } from '@/features/auth/useAuth'
import { readDraft } from '@/features/memories/editorDraft'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** The way back to an unfinished entry — for instance after leaving sign-in. */
export default function DraftLink({ className = 'mt-4' }: { className?: string }) {
  const t = useMemoryMessages().home
  const { user, loading } = useAuth()
  const [found, setFound] = useState(false)
  useEffect(() => {
    if (loading) return
    let active = true
    void readDraft(user?.id ?? null).then((d) => active && setFound(Boolean(d)))
    return () => {
      active = false
    }
  }, [user, loading])

  if (!found) return null
  return (
    <Link to="/moments/new" className={cn('pointer-events-auto flex min-h-11 items-center justify-between gap-3 rounded-xl bg-[#fbf3de] px-3.5 text-[0.76rem] text-graphite ring-1 ring-[#e8d49a] outline-none focus-visible:ring-2 focus-visible:ring-graphite/40', className)}>
      {t.draft}
      <span aria-hidden>›</span>
    </Link>
  )
}
