import { useId, useMemo, useState, type FormEvent } from 'react'

import LoadFailed from '@/components/ui/LoadFailed'
import { privateKey, useResource } from '@/data/store'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { useSignInToAct } from '@/features/auth/useSignInToAct'
import { createComment, deleteComment, fetchComments, updateComment, type BoardComment } from '@/features/board/api'
import CommunityFrame from '@/features/community/components/CommunityFrame'
import type { LocalizedPlace } from '@/features/places/localize'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'
import type { Locale } from '@/lib/i18n/locale'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * /board — visitor notes gathered in one list.
 *
 * The notes are `place_reviews`. There is no separate comment table, and a
 * note does not carry photographs or hearts. Guests can read; writing asks
 * for an account. Only the author can revise or remove what they wrote.
 */
export default function BoardScreen() {
  const copy = useMessages()
  const t = copy.reviews
  const { locale } = useLocale()
  const { user, loading } = useAuth()
  const signIn = useSignInToAct()
  const { index } = usePlaces()
  const places = useMemo(() => sadoPlaces(index?.all ?? [], index?.bySlug.get('sado')?.id ?? null), [index])
  const names = useMemo(() => new Map(places.map((place) => [place.id, place.name])), [places])

  const key = loading ? null : user ? privateKey(user.id, 'board:sado') : 'public:board:sado'
  const board = useResource(key, fetchComments)
  const comments = board.data

  const [query, setQuery] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [writing, setWriting] = useState(false)
  const [editing, setEditing] = useState<BoardComment | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const searchId = useId()
  const placeFilterId = useId()

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (comments ?? []).filter((comment) => {
      if (placeId && comment.place_id !== placeId) return false
      if (!q) return true
      return comment.body.toLowerCase().includes(q) || comment.author_name.toLowerCase().includes(q)
    })
  }, [comments, placeId, query])

  async function remove(comment: BoardComment) {
    setDeleting(comment.id)
    setBanner(null)
    try {
      await deleteComment(comment.id)
      setConfirming(null)
      if (editing?.id === comment.id) setEditing(null)
      board.reload()
    } catch {
      setBanner(t.failed)
    } finally {
      setDeleting(null)
    }
  }

  const empty = comments !== undefined && shown.length === 0
  const emptyText = placeId && !query.trim() ? t.groupEmpty : t.empty

  return (
    <CommunityFrame back="/home?at=jp/sado" backLabel={copy.nav.map} nav="map">
      <header className="flex items-start justify-between gap-3 px-5">
        <h1 className="mt-1 text-[1.7rem] font-extralight tracking-[0.12em] text-graphite">{t.title}</h1>
        {!writing && !editing && (
          <button
            type="button"
            aria-label={user ? t.write : t.signIn}
            onClick={() => {
              if (!user) {
                signIn('/auth/signup')
                return
              }
              setBanner(null)
              setWriting(true)
            }}
            className="mt-1 flex size-11 shrink-0 items-center justify-center rounded-full text-[1.25rem] leading-none text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
          >
            ＋
          </button>
        )}
      </header>

      <div className="sticky top-[env(safe-area-inset-top)] z-10 mt-4 bg-paper-lit/95 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <label htmlFor={searchId} className="sr-only">
            {t.placeholder}
          </label>
          <input
            id={searchId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.placeholder}
            autoComplete="off"
            enterKeyHint="search"
            className={cn(fieldClass, 'min-w-0 flex-1 py-2.5')}
          />
          <div className="relative w-[42%] max-w-40 shrink-0">
            <label htmlFor={placeFilterId} className="sr-only">
              {t.placeLabel}
            </label>
            <select
              id={placeFilterId}
              value={placeId}
              onChange={(event) => setPlaceId(event.target.value)}
              className={cn(fieldClass, 'appearance-none py-2.5 pr-8')}
            >
              <option value="">{t.overall}</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </select>
            <Chevron />
          </div>
        </div>
      </div>

      <div className="px-5">
        {banner && (
          <p role="status" className="mt-4 rounded-xl bg-[#fbf3de] px-4 py-3 text-[0.76rem] leading-relaxed text-graphite ring-1 ring-[#e8d49a]">
            {banner}
          </p>
        )}

        {board.error !== null && comments === undefined && <LoadFailed onRetry={board.reload} />}
        {comments === undefined && board.error === null && (
          <div className="mt-6 h-40 animate-pulse rounded-xl bg-graphite/[0.04] motion-reduce:animate-none" />
        )}
        {empty && <p className="mt-8 text-center text-[0.82rem] font-light leading-relaxed text-graphite-soft">{emptyText}</p>}

        <ol className="-mx-5 mt-4">
          {shown.map((comment) => (
            <li key={comment.id} className="border-b border-graphite/15 px-5 py-4 last:border-b-0">
              <article>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-[0.84rem] text-graphite">{comment.author_name.trim() || t.traveller}</p>
                  <time dateTime={comment.created_at} className="shrink-0 text-[0.66rem] text-graphite-faint">
                    {formatWhen(comment.created_at, locale)}
                  </time>
                </div>
                {comment.place_id && names.get(comment.place_id) && (
                  <p className="mt-1 text-[0.66rem] tracking-[0.08em] text-graphite-soft">{names.get(comment.place_id)}</p>
                )}
                <p className="mt-3 whitespace-pre-wrap break-words text-[0.92rem] font-light leading-relaxed text-graphite">{comment.body}</p>
                {comment.mine && confirming !== comment.id && (
                  <div className="mt-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setWriting(false)
                        setEditing(comment)
                        setBanner(null)
                      }}
                      className="min-h-11 px-2 text-[0.72rem] text-graphite-soft underline decoration-graphite/25 underline-offset-4"
                    >
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(comment.id)}
                      className="min-h-11 px-2 text-[0.72rem] text-[#a0442c] underline decoration-[#a0442c]/30 underline-offset-4"
                    >
                      {t.remove}
                    </button>
                  </div>
                )}
                {confirming === comment.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-[0.72rem] text-graphite-soft">{t.confirmRemove}</p>
                    <button
                      type="button"
                      disabled={deleting === comment.id}
                      onClick={() => void remove(comment)}
                      className="min-h-11 px-2 text-[0.72rem] text-[#a0442c] underline underline-offset-4 disabled:opacity-50"
                    >
                      {t.remove}
                    </button>
                    <button type="button" onClick={() => setConfirming(null)} className="min-h-11 px-2 text-[0.72rem] text-graphite-soft">
                      {t.cancel}
                    </button>
                  </div>
                )}
              </article>
            </li>
          ))}
        </ol>
      </div>

      {(writing || editing) && (
        <CommentForm
          title={editing ? t.edit : t.write}
          commentId={editing?.id}
          places={places}
          initialPlaceId={editing?.place_id ?? (placeId || places[0]?.id || '')}
          initialBody={editing?.body ?? ''}
          submitLabel={editing ? t.save : t.post}
          onCancel={() => {
            setWriting(false)
            setEditing(null)
          }}
          onSaved={(notice) => {
            setWriting(false)
            setEditing(null)
            setBanner(notice)
            board.reload()
          }}
        />
      )}
    </CommunityFrame>
  )
}

function CommentForm({
  title,
  commentId,
  places,
  initialPlaceId,
  initialBody = '',
  submitLabel,
  onCancel,
  onSaved,
}: {
  title: string
  commentId?: string
  places: readonly LocalizedPlace[]
  initialPlaceId: string
  initialBody?: string
  submitLabel: string
  onCancel: () => void
  onSaved: (notice: string | null) => void
}) {
  const t = useMessages().reviews
  const placeField = useId()
  const bodyField = useId()
  const [placeId, setPlaceId] = useState(initialPlaceId)
  const [body, setBody] = useState(initialBody)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = body.trim()
    if (!placeId || !text || busy) return
    setBusy(true)
    setError(null)
    try {
      if (commentId) await updateComment(commentId, text)
      else await createComment(placeId, text)
      onSaved(null)
    } catch {
      setError(t.failed)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-paper-lit" role="dialog" aria-modal="true" aria-label={title}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2 pt-[env(safe-area-inset-top)]">
        <button type="button" onClick={onCancel} disabled={busy} className="min-h-11 justify-self-start px-3 text-[0.84rem] text-graphite-soft disabled:opacity-40">
          {t.cancel}
        </button>
        <h2 className="text-[0.84rem] tracking-[0.08em] text-graphite">{title}</h2>
        <span aria-hidden />
      </div>
      <form onSubmit={(event) => void submit(event)} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <label htmlFor={placeField} className="sr-only">
          {t.placeLabel}
        </label>
        <div className="relative">
          <select
            id={placeField}
            value={placeId}
            onChange={(event) => setPlaceId(event.target.value)}
            required
            disabled={Boolean(commentId)}
            className={cn(fieldClass, 'appearance-none py-2.5 pr-10 disabled:opacity-60')}
          >
            {places.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </select>
          <Chevron />
        </div>

        <label htmlFor={bodyField} className="sr-only">
          {t.title}
        </label>
        <textarea
          id={bodyField}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={400}
          required
          placeholder={t.placeholder}
          className="mt-4 min-h-40 w-full flex-1 resize-none bg-transparent text-[16px] font-light leading-relaxed text-graphite outline-none placeholder:text-graphite-faint"
        />

        {error && (
          <p role="alert" className="mt-3 text-[0.76rem] text-[#a0442c]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !placeId || body.trim().length === 0}
          className="mt-auto flex min-h-12 w-full shrink-0 items-center justify-center rounded-full bg-graphite text-[0.86rem] text-paper-lit disabled:opacity-40"
        >
          {busy ? t.posting : submitLabel}
        </button>
      </form>
    </div>
  )
}

function sadoPlaces(all: readonly LocalizedPlace[], regionId: string | null): LocalizedPlace[] {
  if (!regionId) return []
  const region = all.find((place) => place.id === regionId)
  const spots = all.filter((place) => place.parentId === regionId).sort((a, b) => a.name.localeCompare(b.name, 'ja'))
  return region ? [region, ...spots] : spots
}

function formatWhen(iso: string, locale: Locale): string {
  const tag = locale === 'zh-Hans' ? 'zh-CN' : locale
  return new Intl.DateTimeFormat(tag, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 10 6" className="pointer-events-none absolute right-3.5 top-1/2 h-1.5 w-2.5 -translate-y-1/2 text-graphite-soft">
      <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

const fieldClass =
  'block w-full rounded-xl bg-white/90 px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 placeholder:text-graphite-faint focus:ring-graphite/35'
