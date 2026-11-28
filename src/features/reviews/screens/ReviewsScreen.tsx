import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { REVIEWS_KEY, usePlaceReviews, useReviews } from '@/data/reviews'
import { invalidate } from '@/data/store'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { useSignInToAct } from '@/features/auth/useSignInToAct'
import { createReview, deleteReview, updateReview, type PlaceReview } from '@/features/reviews/api'
import LoadFailed from '@/components/ui/LoadFailed'
import AppShell from '@/layouts/AppShell'
import { worldHref, worldPathOf } from '@/features/world/geo/regions'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { formatAgo } from '@/lib/i18n/locale'
import { useMessages } from '@/lib/i18n/useMessages'
import { cn } from '@/lib/cn'

/** A note that is not about one place. The composer uses this as its empty value. */
const OVERALL = ''

/**
 * Move the list to `top`. It starts gently and gathers speed (ease-in),
 * rather than the browser's smooth scroll, which slows before it arrives.
 */
function glideTo(root: HTMLElement, top: number): () => void {
  const from = root.scrollTop
  const distance = top - from
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || Math.abs(distance) < 2) {
    root.scrollTop = top
    return () => {}
  }
  const duration = Math.min(980, Math.max(460, Math.abs(distance) * 0.42))
  const start = performance.now()
  let frame = 0
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    root.scrollTop = from + distance * t * t
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
  return () => cancelAnimationFrame(frame)
}

/**
 * The one place notes are written.
 *
 * Each profile card only reads its own. Here they are gathered, still
 * separated by the place they belong to. A note can also belong to no place.
 * The place this screen was opened from is read on its own, so its older
 * notes are not dropped because newer notes were written somewhere else.
 */
export default function ReviewsScreen() {
  const copy = useMessages()
  const { locale } = useLocale()
  const { session } = useAuth()
  const signIn = useSignInToAct()
  const { index } = usePlaces()
  const feed = useReviews()
  const [params] = useSearchParams()
  const focusId = params.get('place')
  const focusedPage = usePlaceReviews(focusId, 300)

  const places = useMemo(
    () => (index?.all ?? []).filter((place) => place.kind === 'destination').sort((a, b) => a.name.localeCompare(b.name, locale)),
    [index, locale],
  )
  const placeName = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])

  // Only a published destination may be the composer's place. A region, an
  // unpublished place, or an unknown id is absent from the select, and
  // submitting it is refused. The index can arrive after the first paint, so
  // a real destination is filled in once, without disturbing a later choice.
  const composerPlace = focusId && placeName.has(focusId) ? focusId : OVERALL
  const [placeId, setPlaceId] = useState(composerPlace)
  const [trackedFocus, setTrackedFocus] = useState(focusId)
  const [placesReady, setPlacesReady] = useState(index !== null)
  if (focusId !== trackedFocus || (index !== null && !placesReady)) {
    setTrackedFocus(focusId)
    setPlacesReady(index !== null)
    setPlaceId(composerPlace)
  }

  const groups = useMemo(() => {
    const byPlace = new Map<string, PlaceReview[]>()
    for (const review of feed.data ?? []) {
      const id = review.place_id ?? OVERALL
      const list = byPlace.get(id) ?? []
      list.push(review)
      byPlace.set(id, list)
    }
    if (focusId && focusedPage.data) byPlace.set(focusId, focusedPage.data)
    const focused = focusId && focusId !== OVERALL && (placeName.has(focusId) || byPlace.has(focusId)) ? [focusId] : []
    const rest = [...byPlace.keys()].filter((id) => id !== OVERALL && id !== focusId)
    const showOverall = byPlace.has(OVERALL) || placeId === OVERALL
    const order = [...focused, ...(showOverall ? [OVERALL] : []), ...rest]
    return order.map((id) => ({ id, place: id ? (placeName.get(id) ?? null) : null, notes: byPlace.get(id) ?? [] }))
  }, [feed.data, focusId, focusedPage.data, placeId, placeName])

  const [text, setText] = useState('')
  const [composing, setComposing] = useState(false)
  const [showName, setShowName] = useState(true)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [menu, setMenu] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null)
  const [postedId, setPostedId] = useState<string | null>(null)
  const [litId, setLitId] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const scrolled = useRef<string | null>(null)
  const cancelGlide = useRef<(() => void) | null>(null)

  useEffect(() => () => cancelGlide.current?.(), [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!postedId || scrolled.current === postedId) return
    const root = scroller.current
    if (!root) return
    const node = root.querySelector(`[data-review="${CSS.escape(postedId)}"]`)
    if (!(node instanceof HTMLElement)) return
    scrolled.current = postedId
    const section = node.closest('section')
    const target = section instanceof HTMLElement ? section : node
    const top = target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop
    cancelGlide.current?.()
    cancelGlide.current = glideTo(root, Math.max(0, top - 8))
    setLitId(postedId)
    window.setTimeout(() => setLitId((current) => (current === postedId ? null : current)), 1000)
  }, [postedId, feed.data, focusedPage.data])

  async function publish(event: FormEvent) {
    event.preventDefault()
    if (!session) {
      signIn('/auth/signin')
      return
    }
    const body = text.trim()
    if (body.length < 1 || body.length > 400 || saving) return
    setSaving(true)
    setFailed(false)
    try {
      const id = await createReview(placeId || null, body, showName)
      const place = placeId ? placeName.get(placeId)?.name : null
      setNotice({ id, text: copy.reviews.posted(place ?? copy.reviews.overall) })
      setPostedId(id)
      setText('')
      setComposing(false)
      invalidate(REVIEWS_KEY)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  async function saveEdit(id: string) {
    const body = draft.trim()
    if (body.length < 1 || body.length > 400) return
    setSaving(true)
    setFailed(false)
    try {
      await updateReview(id, body)
      setEditing(null)
      invalidate(REVIEWS_KEY)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    setSaving(true)
    setFailed(false)
    try {
      await deleteReview(id)
      setConfirming(null)
      invalidate(REVIEWS_KEY)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const returning = focusId ? (placeName.get(focusId) ?? null) : null

  return (
    <AppShell active="map">
      <div className="relative h-full bg-paper-lit">
      <div ref={scroller} className="h-full overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-md px-5 pb-[calc(max(0.75rem,env(safe-area-inset-bottom))+15rem)] pt-[max(1.25rem,env(safe-area-inset-top))]">
          <Link to={backHref(params.get('from'), returning)} className="inline-flex min-h-11 items-center text-[0.72rem] tracking-[0.08em] text-graphite-soft">
            ‹ {returning ? returning.name : copy.reviews.back}
          </Link>
          <h1 className="mt-2 text-[1.7rem] font-extralight tracking-[0.12em] text-graphite">{copy.reviews.title}</h1>

          {feed.error && !feed.data ? (
            <LoadFailed onRetry={feed.reload} />
          ) : (
            <div className="mt-8 space-y-8">
              {groups.length === 0 && feed.data && <p className="text-[0.8rem] font-light text-graphite-faint">{copy.reviews.empty}</p>}
              {groups.map((group) => (
                <section key={group.id || 'overall'} aria-label={group.place?.name ?? copy.reviews.overall}>
                  <h2 lang={group.place ? 'ja' : undefined} className="text-[1.05rem] font-light tracking-[0.08em] text-graphite">
                    {group.place?.name ?? copy.reviews.overall}
                  </h2>
                  {group.place?.nameLatin && (
                    <p className="mt-0.5 text-[0.6rem] uppercase tracking-[0.2em] text-graphite-soft">{group.place.nameLatin}</p>
                  )}
                  {group.notes.length === 0 ? (
                    <p className="mt-3 text-[0.76rem] font-light text-graphite-faint">{group.place ? copy.reviews.groupEmpty : copy.reviews.overallEmpty}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-graphite/10 border-t border-graphite/10">
                      {group.notes.map((review) => (
                        <li
                          key={review.id}
                          data-review={review.id}
                          className={cn(
                            'relative rounded-lg py-3 transition-colors duration-500',
                            menu === review.id && 'z-10',
                            litId === review.id && 'bg-graphite/[0.07]',
                          )}
                        >
                          {editing === review.id ? (
                            <div>
                              <textarea
                                value={draft}
                                maxLength={400}
                                rows={3}
                                onChange={(event) => setDraft(event.target.value)}
                                className="w-full resize-none rounded-xl bg-white/70 px-3.5 py-3 text-[0.9rem] font-light leading-relaxed text-graphite ring-1 ring-graphite/15 outline-none focus-visible:ring-graphite/40"
                              />
                              <div className="mt-2 flex gap-3">
                                <button type="button" onClick={() => saveEdit(review.id)} disabled={saving || draft.trim().length < 1} className="min-h-9 text-[0.74rem] text-graphite underline decoration-graphite/30 underline-offset-4 disabled:opacity-40">
                                  {copy.reviews.save}
                                </button>
                                <button type="button" onClick={() => setEditing(null)} className="min-h-9 text-[0.74rem] text-graphite-soft">
                                  {copy.reviews.cancel}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-1">
                                <div className="min-w-0 flex-1">
                                  <p className="text-[0.86rem] text-graphite">
                                    {review.author_name || copy.reviews.traveller}
                                    <span className="mx-1.5 text-graphite-soft">·</span>
                                    <time dateTime={review.created_at} className="text-[0.8rem] text-graphite-soft">
                                      {formatAgo(review.created_at, locale)}
                                    </time>
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap text-[0.78rem] leading-relaxed text-graphite">{review.body}</p>
                                </div>
                                {review.mine && (
                                  <NoteMenu
                                    open={menu === review.id}
                                    onToggle={() => setMenu((current) => (current === review.id ? null : review.id))}
                                    onClose={() => setMenu((current) => (current === review.id ? null : current))}
                                    onEdit={() => {
                                      setMenu(null)
                                      setEditing(review.id)
                                      setDraft(review.body)
                                    }}
                                    onAskRemove={() => {
                                      setMenu(null)
                                      setConfirming(review.id)
                                    }}
                                  />
                                )}
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="absolute inset-x-0 z-30 mx-auto w-full max-w-md px-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.35rem)]">
      {notice && (
        <p role="status" className="mb-2 text-center text-[0.75rem] tracking-[0.04em] text-graphite">
          {notice.text}
        </p>
      )}
      <form
        onSubmit={publish}
      >
        <div className="rounded-[1.35rem] bg-white/95 px-2 py-1.5 shadow-[0_10px_30px_-18px_rgba(51,48,43,0.55)] ring-1 ring-graphite/10 backdrop-blur-md">
          <div className="flex items-start gap-1.5">
            <label className="sr-only" htmlFor="review-place">
              {copy.reviews.placeLabel}
            </label>
            <select
              id="review-place"
              value={placeId}
              onChange={(event) => setPlaceId(event.target.value)}
              className="mt-1 h-11 max-w-[7.25rem] shrink-0 truncate rounded-full bg-paper-lit px-3 text-[0.78rem] normal-case tracking-normal text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
            >
              <option value={OVERALL}>{copy.reviews.overall}</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {placeOptionLabel(place)}
                </option>
              ))}
            </select>
            <div className="min-w-0 flex-1">
              <label className="sr-only" htmlFor="review-body">
                {copy.reviews.title}
              </label>
              <textarea
                id="review-body"
                value={text}
                maxLength={400}
                rows={composing ? 4 : 1}
                placeholder={placeId ? copy.reviews.placeholder : copy.reviews.overallPlaceholder}
                onChange={(event) => setText(event.target.value)}
                onFocus={() => setComposing(true)}
                onBlur={(event) => {
                  const next = event.relatedTarget
                  if (next instanceof Node && event.currentTarget.form?.contains(next)) return
                  if (text.trim().length === 0) setComposing(false)
                }}
                onKeyDown={(event) => {
                  if (!composing && event.key === 'Enter') {
                    event.preventDefault()
                    setComposing(true)
                  }
                }}
                className={cn(
                  'w-full resize-none bg-transparent px-1.5 py-2.5 text-[0.9rem] font-light leading-relaxed normal-case tracking-normal text-graphite outline-none placeholder:text-graphite-faint',
                  composing ? 'min-h-24' : 'h-11 overflow-hidden',
                )}
              />
              {composing && session && (
                <label className="mb-1 flex min-h-9 items-center gap-2 text-[0.78rem] text-graphite">
                  <input
                    type="checkbox"
                    checked={showName}
                    onChange={(event) => setShowName(event.target.checked)}
                    className="size-4 shrink-0 accent-graphite"
                  />
                  <span>{copy.reviews.showName}</span>
                </label>
              )}
            </div>
            <button
              type="submit"
              disabled={Boolean(session) && (saving || text.trim().length < 1)}
              onMouseDown={(event) => event.preventDefault()}
              className="mt-1 flex h-11 shrink-0 items-center justify-center rounded-full bg-graphite px-4 text-[0.78rem] tracking-[0.06em] text-paper-lit outline-none focus-visible:ring-2 focus-visible:ring-graphite/40 disabled:opacity-40"
            >
              {session && saving ? copy.reviews.posting : copy.reviews.post}
            </button>
          </div>
          {failed && !confirming && <p className="px-2 pb-1 text-[0.72rem] text-graphite-soft">{copy.reviews.failed}</p>}
        </div>
      </form>
      </div>
      {confirming && (
        <RemoveConfirm
          saving={saving}
          failed={failed}
          onCancel={() => {
            if (!saving) setConfirming(null)
          }}
          onRemove={() => remove(confirming)}
        />
      )}
      </div>
    </AppShell>
  )
}

/**
 * The author's own note keeps edit and delete behind three dots, so the
 * list itself stays a list of writing. Delete is asked in a screen-centered
 * dialog, not in this menu.
 */
function NoteMenu({
  open,
  onToggle,
  onClose,
  onEdit,
  onAskRemove,
}: {
  open: boolean
  onToggle: () => void
  onClose: () => void
  onEdit: () => void
  onAskRemove: () => void
}) {
  const copy = useMessages()
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !rootRef.current?.contains(event.target as Node)) {
        onCloseRef.current()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative -mt-2.5 -mr-2 shrink-0">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={copy.reviews.actions}
        onClick={onToggle}
        className="flex size-11 items-center justify-center rounded-full text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor">
          <circle cx="8" cy="3.2" r="1.35" />
          <circle cx="8" cy="8" r="1.35" />
          <circle cx="8" cy="12.8" r="1.35" />
        </svg>
      </button>
      <div
        id={menuId}
        aria-hidden={!open}
        inert={!open}
        className={cn(
          'absolute right-0 top-10 z-20 min-w-40 rounded-xl py-1.5',
          'bg-[rgba(252,249,242,0.96)] backdrop-blur-[10px]',
          'shadow-[0_0_0_0.5px_rgba(51,48,43,0.08),0_8px_24px_-10px_rgba(80,112,128,0.28)]',
          'transition-[opacity,translate] duration-200 ease-out',
          open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0',
        )}
      >
        <ul aria-label={copy.reviews.actions}>
          <li>
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={onEdit}
              className="flex min-h-11 w-full items-center px-3.5 text-left text-[0.84rem] text-graphite outline-none focus-visible:bg-graphite/[0.05]"
            >
              {copy.reviews.edit}
            </button>
          </li>
          <li>
            <button
              type="button"
              tabIndex={open ? 0 : -1}
              onClick={onAskRemove}
              className="flex min-h-11 w-full items-center px-3.5 text-left text-[0.84rem] text-[#a0442c] outline-none focus-visible:bg-graphite/[0.05]"
            >
              {copy.reviews.remove}
            </button>
          </li>
        </ul>
      </div>
    </div>
  )
}

/** Asks once, in the middle of the screen. Cancel is on the left, delete on the right. */
function RemoveConfirm({
  saving,
  failed,
  onCancel,
  onRemove,
}: {
  saving: boolean
  failed: boolean
  onCancel: () => void
  onRemove: () => void
}) {
  const copy = useMessages()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  useEffect(() => {
    panelRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancelRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(51,48,43,0.32)] px-8"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-[18rem] rounded-2xl bg-paper-lit px-5 pt-6 pb-4 shadow-[0_18px_50px_-24px_rgba(51,48,43,0.7)] outline-none"
      >
        <p id={titleId} className="text-center text-[0.92rem] leading-relaxed text-graphite">
          {copy.reviews.confirmRemove}
        </p>
        {failed && <p className="mt-2 text-center text-[0.72rem] text-[#a0442c]">{copy.reviews.failed}</p>}
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="min-h-11 flex-1 rounded-full text-[0.84rem] text-graphite ring-1 ring-graphite/20 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40 disabled:opacity-40"
          >
            {copy.reviews.cancel}
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={saving}
            className="min-h-11 flex-1 rounded-full text-[0.84rem] text-[#a0442c] ring-1 ring-[#a0442c]/35 outline-none focus-visible:ring-2 focus-visible:ring-[#a0442c]/40 disabled:opacity-40"
          >
            {copy.reviews.remove}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Back to the profile that opened this screen, never an address outside LINKA. */
function backHref(from: string | null, place: { slug: string; lat: number; lng: number } | null): string {
  if (from && isProfilePath(from)) return from
  if (place) return worldHref(worldPathOf(place), place.slug)
  return '/home'
}

/** トキの森公園（Toki no Mori Kōen）— the romanization stored with the place. */
function placeOptionLabel(place: { name: string; romanizedName: string | null }): string {
  const romaji = place.romanizedName?.trim()
  if (!romaji || romaji === place.name) return place.name
  return `${place.name}（${romaji}）`
}

function isProfilePath(from: string): boolean {
  if (!from.startsWith('/') || from.startsWith('//') || from.includes('\\') || from.includes('://')) return false
  const path = from.split('?')[0]
  return path === '/home' || path.startsWith('/place/') || path.startsWith('/t/')
}
