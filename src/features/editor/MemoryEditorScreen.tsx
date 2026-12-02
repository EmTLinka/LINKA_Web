import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import { GRAIN } from '@/components/notebook/Notebook'
import LoadFailed from '@/components/ui/LoadFailed'
import { useMyMemories, useMyPlaces } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import MemoryEditor, { type EditorStart } from '@/features/editor/MemoryEditor'
import { randomUUID } from '@/features/editor/uuid'
import SignInGate from '@/features/journey/SignInGate'
import type { MemoryRecord } from '@/features/memories/api'
import { readDraft, type MemoryDraft } from '@/features/memories/editorDraft'
import { fetchIdea, type MemoryIdea } from '@/features/memories/extras'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/**
 * /moments/new and /moments/:id/edit.
 *
 * Writing a new memory needs no account: photos and words stay on this device
 * (see memories/draft.ts) and an account is asked for when saving. Editing a
 * saved one is the owner's alone.
 */
export default function MemoryEditorScreen() {
  const { id } = useParams()
  const t = useMemoryMessages().editor
  const navigate = useNavigate()

  return (
    <div className="h-dvh overflow-y-auto overscroll-contain bg-paper-lit text-graphite">
      <div aria-hidden className="pointer-events-none fixed inset-0" style={{ backgroundImage: GRAIN }} />
      <div className="relative mx-auto max-w-md px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <header className="flex min-h-12 items-center">
          <button
            type="button"
            onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(id ? `/moments/${id}` : '/home'))}
            aria-label={t.back}
            className="-ml-3 flex size-11 items-center justify-center rounded-full text-[1.25rem] text-graphite outline-none focus-visible:ring-1 focus-visible:ring-graphite/40"
          >
            ←
          </button>
          <h1 className="flex-1 pr-8 text-center text-[1.1rem] font-light tracking-[0.08em]">{id ? t.editTitle : t.addTitle}</h1>
        </header>
        <div className="mt-3">{id ? <ExistingEntry id={id} /> : <NewEntry />}</div>
      </div>
    </div>
  )
}

function Skeleton() {
  const t = useMemoryMessages().editor
  return <div role="status" aria-label={t.loading} className="h-72 animate-pulse rounded-2xl bg-graphite/[0.04] motion-reduce:animate-none" />
}

function NewEntry() {
  const { user, loading } = useAuth()
  const { index, error, reload } = usePlaces()
  const [params] = useSearchParams()
  // Read once: after sign-in the same draft is picked up, with the person now known.
  const [start, setStart] = useState<{ owner: string | null; draft: MemoryDraft | null } | null>(null)
  const [round, setRound] = useState(0)
  const userId = user?.id ?? null

  useEffect(() => {
    if (loading) return
    let active = true
    void readDraft(userId).then((draft) => active && setStart({ owner: userId, draft }))
    return () => {
      active = false
    }
  }, [loading, userId, round])

  if (error && !index) return <LoadFailed onRetry={reload} />
  if (!index || !start || start.owner !== userId) return <Skeleton />

  const from = { place: params.get('place'), mine: params.get('mine') }
  return (
    <MemoryEditor
      key={`${userId ?? 'guest'}:${round}`}
      start={{ kind: 'new', draft: start.draft, memoryId: start.draft?.memoryId ?? randomUUID(), from }}
      onRestart={() => {
        setStart(null)
        setRound((n) => n + 1)
      }}
    />
  )
}

function ExistingEntry({ id }: { id: string }) {
  const t = useMemoryMessages().editor
  const { session, user } = useAuth()
  const { index } = usePlaces()
  const memories = useMyMemories()
  const places = useMyPlaces()
  const found = memories.data?.find((m) => m.id === id) ?? null

  if (!session) return <SignInGate />
  if (memories.error && !memories.data) return <LoadFailed onRetry={memories.reload} />
  if (!index || !memories.data || places.data === undefined) return <Skeleton />
  // A verified visit's words are edited on its own page; there is nothing else to change.
  if (!found) return <p className="mt-16 text-center text-[0.86rem] font-light text-graphite-soft">{t.notFound}</p>
  if (found.kind !== 'past') {
    return (
      <p className="mt-16 text-center">
        <Link to={`/moments/${found.visit_id ?? id}`} className="text-[0.86rem] underline underline-offset-4">{t.back}</Link>
      </p>
    )
  }
  return <WithIdea key={`${user?.id}:${found.id}`} memory={found} />
}

/** The idea is read before the form opens, so saving never overwrites one it had not seen. */
function WithIdea({ memory }: { memory: MemoryRecord }) {
  const [idea, setIdea] = useState<{ value: MemoryIdea | null; failed: boolean } | null>(null)
  const [first] = useState(memory)
  useEffect(() => {
    let active = true
    fetchIdea(first.id).then(
      (value) => active && setIdea({ value, failed: false }),
      () => active && setIdea({ value: null, failed: true }),
    )
    return () => {
      active = false
    }
  }, [first.id])

  if (!idea) return <Skeleton />
  const start: EditorStart = { kind: 'edit', memory: first, idea: idea.value, ideaUnknown: idea.failed }
  return <MemoryEditor start={start} />
}
