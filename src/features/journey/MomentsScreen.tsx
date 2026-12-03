import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import LanguageSwitcher from '@/components/ui/LanguageSwitcher'
import LoadFailed from '@/components/ui/LoadFailed'
import { entryDate, memoryRemoved, memorySaved, type JourneyEntry } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import SignInGate from '@/features/journey/SignInGate'
import { proposalKindOf } from '@/features/journey/proposalKind'
import { useJourney } from '@/features/journey/useJourney'
import { deletePastMemory, removeMemoryPhoto, saveMemory } from '@/features/memories/api'
import MemoryDraftNotice from '@/features/memories/MemoryDraftNotice'
import { thumbPathOf } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { worldHref, worldPathOf } from '@/features/world/geo/regions'
import AppShell from '@/layouts/AppShell'
import { MOOD_EMOJI, type Mood } from '@/lib/i18n/journeyMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import type { Locale } from '@/lib/i18n/locale'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMessages } from '@/lib/i18n/useMessages'
import { MomentScreen, PastMemoryScreen } from '@/routes/lazyScreens'

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Moments — the travel journal as a list. Newest first, divided by year.
 * A place on Sado, a proposal, or any words can narrow it. A LINKA Touch
 * keeps its :))) mark; a journal entry is the person's own record.
 */
export default function MomentsScreen() {
  const copy = useMessages()
  const cc = useCommunityMessages()
  const journey = useJourney()
  const { session } = useAuth()
  const { locale } = useLocale()
  const { index } = usePlaces()
  const [query, setQuery] = useState('')
  const [place, setPlace] = useState('all')

  const choices = useMemo(() => placeChoices(journey.moments, index?.all ?? [], locale), [journey.moments, index, locale])
  const chosenPlace = choices.searchable.some((item) => item.id === place) ? place : 'all'

  const shown = journey.moments.filter((entry) => {
    if (chosenPlace !== 'all' && placeKey(entry) !== chosenPlace) return false
    return matchesQuery(entry, query, kindLabel(entry, cc))
  })

  // Every photo of the entries shown, loaded together (thumbnails where they exist).
  const urls = usePhotoUrls(shown.flatMap((entry) => entry.memory?.memory_photos ?? []))
  /** The entry's photos as links: its chosen cover first, then the rest in order. */
  const photosOf = (entry: JourneyEntry): (string | null)[] => {
    const memory = entry.memory
    if (!memory) return []
    const ordered = [...memory.memory_photos].sort((a, b) => a.position - b.position)
    const cover = ordered.find((photo) => photo.id === memory.cover_photo_id)
    const list = cover ? [cover, ...ordered.filter((photo) => photo !== cover)] : ordered
    return list.map((photo) => urls[thumbPathOf(photo.storage_path)] ?? urls[photo.storage_path] ?? null)
  }

  const groups: { year: string; entries: JourneyEntry[] }[] = []
  for (const entry of shown) {
    const label = entryDate(entry)?.slice(0, 4) ?? '—'
    const last = groups.at(-1)
    if (last?.year === label) last.entries.push(entry)
    else groups.push({ year: label, entries: [entry] })
  }

  return (
    <AppShell active="moments">
      <div className="h-full overflow-y-auto overscroll-contain bg-[#f7f4ee]">
        <div className="relative mx-auto max-w-md px-5 pb-36">
          <header className="sticky top-0 z-20 -mx-5 flex items-center justify-between gap-3 bg-[#f7f4ee]/95 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 backdrop-blur-sm">
            <Link
              to="/home"
              aria-label={copy.a11y.backTo(copy.world.title)}
              className="-ml-1 flex min-h-11 shrink-0 items-center rounded-lg px-1 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
            >
              <img src="/logo/linka-logo.svg" alt="" className="h-8 w-auto" />
            </Link>
            <LanguageSwitcher />
          </header>

          <div className="mt-4 flex items-start justify-between gap-3">
            <div>
              <h1 className="text-[1.85rem] font-light leading-none tracking-[0.06em] text-graphite">{copy.moments.title}</h1>
              <p className="mt-2 text-[0.86rem] text-graphite-soft">{cc.diary.subtitle}</p>
            </div>
            {session && (
              <Link
                to="/moments/new"
                aria-label={cc.diary.add}
                onPointerEnter={PastMemoryScreen.warm}
                onTouchStart={PastMemoryScreen.warm}
                onFocus={PastMemoryScreen.warm}
                className="mt-1 flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-[#2a2724] px-4 text-[0.84rem] text-white shadow-[0_8px_18px_-10px_rgba(51,48,43,0.7)] outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
              >
                <span aria-hidden className="text-[1.05rem] leading-none">+</span>
                {cc.diary.add}
              </Link>
            )}
          </div>

          <MemoryDraftNotice variant="page" />

          {!session && <SignInGate />}

          {session && journey.error !== null && !journey.ready && <LoadFailed onRetry={journey.reload} />}

          {session && !journey.ready && journey.error === null && (
            <div className="mt-10 h-64 animate-pulse rounded-sm bg-graphite/[0.04] motion-reduce:animate-none" />
          )}

          {session && journey.ready && journey.moments.length > 0 && (
            <div className="mt-5 space-y-2">
              <label className="block">
                <span className="sr-only">{cc.diary.search}</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={cc.diary.search}
                  className="min-h-11 w-full rounded-full bg-white px-4 text-[0.86rem] text-graphite shadow-[0_1px_2px_rgba(51,48,43,0.06)] ring-1 ring-graphite/10 outline-none placeholder:text-graphite-soft"
                />
              </label>
              <PlaceFilter
                allLabel={cc.diary.allPlaces}
                searchLabel={cc.diary.placeSearch}
                emptyLabel={cc.diary.noPlace}
                proposalLabel={cc.diary.proposal}
                value={chosenPlace}
                onChange={setPlace}
                journal={choices.journal}
                searchable={choices.searchable}
              />
            </div>
          )}

          {session && journey.ready && journey.moments.length === 0 && (
            <div className="mt-16 text-center">
              <p className="text-[0.92rem] font-light leading-relaxed text-graphite">{cc.diary.empty}</p>
              <p className="mt-3 text-[0.78rem] font-light leading-relaxed text-graphite-soft">
                {cc.diary.emptyTouch}
                <br />
                {cc.diary.emptyAdd}
              </p>
            </div>
          )}

          {session && journey.ready && journey.moments.length > 0 && shown.length === 0 && (
            <p className="mt-12 text-center text-[0.86rem] font-light text-graphite-soft">{cc.diary.filterEmpty}</p>
          )}

          {groups.map(({ year: label, entries }) => (
            <section key={label} className="mt-8">
              <p className="flex items-center gap-3 text-[0.78rem] tabular-nums tracking-[0.28em] text-graphite-soft">
                {label === '—' ? cc.diary.noDate : label}
                <span aria-hidden className="h-px flex-1 border-t border-dashed border-graphite/30" />
              </p>
              <ol>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <MomentRow entry={entry} locale={locale} photos={photosOf(entry)} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </AppShell>
  )
}

type PlaceChoice = { id: string; name: string; search: string; proposal: boolean }

function PlaceFilter({
  allLabel,
  searchLabel,
  emptyLabel,
  proposalLabel,
  value,
  onChange,
  journal,
  searchable,
}: {
  allLabel: string
  searchLabel: string
  emptyLabel: string
  proposalLabel: string
  value: string
  onChange: (id: string) => void
  journal: PlaceChoice[]
  searchable: PlaceChoice[]
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const selected = value === 'all' ? null : searchable.find((item) => item.id === value) ?? null

  useEffect(() => {
    if (!open) return
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const q = text.trim().toLowerCase()
  const shown = q
    ? searchable.filter((item) => `${item.name} ${item.search}`.toLowerCase().includes(q)).slice(0, 20)
    : journal

  function pick(id: string) {
    onChange(id)
    setText('')
    setOpen(false)
  }

  return (
    <div ref={root} className="relative">
      <div className="flex min-h-11 items-center rounded-full bg-white shadow-[0_1px_2px_rgba(51,48,43,0.06)] ring-1 ring-graphite/10">
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((current) => !current)}
          className="flex min-h-11 min-w-0 flex-1 items-center px-4 text-left text-[0.86rem] text-graphite outline-none"
        >
          <span className="truncate">{selected ? selected.name : allLabel}</span>
        </button>
        {selected ? (
          <button type="button" aria-label={allLabel} onClick={() => pick('all')} className="mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-graphite-soft">
            <ClearIcon />
          </button>
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none mr-3 size-4 shrink-0 text-graphite-soft">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      {open && (
        <div className="absolute inset-x-0 z-30 mt-2 rounded-2xl bg-white p-2 shadow-[0_16px_40px_-24px_rgba(51,48,43,0.45)] ring-1 ring-graphite/10">
          <input
            autoFocus
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={searchLabel}
            aria-label={searchLabel}
            className="min-h-11 w-full rounded-full bg-[#f7f4ee] px-4 text-[0.86rem] text-graphite outline-none placeholder:text-graphite-soft"
          />
          <ul role="listbox" className="mt-1 max-h-64 overflow-y-auto">
            <li>
              <button type="button" onClick={() => pick('all')} className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-[0.86rem] text-graphite">
                {allLabel}
              </button>
            </li>
            {shown.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={item.id === value}
                  onClick={() => pick(item.id)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-[0.86rem] text-graphite"
                >
                  <span className="truncate">{item.name}</span>
                  {item.proposal && <span className="shrink-0 text-[0.72rem] text-graphite-soft">{proposalLabel}</span>}
                </button>
              </li>
            ))}
            {q && shown.length === 0 && <li className="px-3 py-3 text-[0.78rem] text-graphite-soft">{emptyLabel}</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

function MomentRow({ entry, locale, photos }: { entry: JourneyEntry; locale: Locale; photos: (string | null)[] }) {
  const copy = useMessages()
  const cc = useCommunityMessages()
  const { user } = useAuth()
  const [deleting, setDeleting] = useState<'idle' | 'confirm' | 'busy' | 'failed'>('idle')
  const memory = entry.memory
  const place = entry.place
  const name = entry.kind === 'visit' ? entry.place.name : (entry.place?.name ?? entry.label ?? '')
  const written = Boolean(memory?.note?.trim() || memory?.mood)
  const hasPhotos = (memory?.memory_photos.length ?? 0) > 0
  const shared = memory?.visibility === 'public'
  const kind = proposalKindOf(memory?.proposal_kind)
  const date = dayLabel(entry, locale)
  const mapHref = place ? worldHref(worldPathOf(place), place.slug) : null
  const writeHref = entry.kind === 'past' ? `/moments/${entry.id}/edit` : `/moments/${entry.id}`

  async function remove() {
    if (!user) return
    setDeleting('busy')
    try {
      if (entry.kind === 'past') {
        await deletePastMemory(entry.memory)
        memoryRemoved(user.id, entry.memory.id)
      } else if (memory) {
        // The visit stays. The words, the mood and the photos are what placed
        // the pin, so all three go — a photo left behind would keep the pin.
        const saved = await saveMemory(memory, { visitId: entry.visit.id, placeId: entry.visit.place_id }, {
          note: '',
          mood: null,
        })
        const left = [...memory.memory_photos]
        try {
          while (left.length > 0) {
            await removeMemoryPhoto(left[0])
            left.shift()
          }
        } finally {
          memorySaved(user.id, {
            ...saved.memory,
            memory_photos: left,
            cover_photo_id: left.some((photo) => photo.id === saved.memory.cover_photo_id) ? saved.memory.cover_photo_id : null,
          })
        }
      }
      setDeleting('idle')
    } catch {
      setDeleting('failed')
    }
  }

  return (
    <article className="pt-7">
      <Link
        to={`/moments/${entry.id}`}
        onPointerEnter={MomentScreen.warm}
        onTouchStart={MomentScreen.warm}
        onFocus={MomentScreen.warm}
        className="flex gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-graphite/30"
      >
      <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {date && <h2 className="text-[1.45rem] font-light leading-none tracking-[0.02em] text-graphite">{date}</h2>}
        <p lang="ja" className="flex min-w-0 items-center gap-1 text-[1.02rem] text-graphite">
          <PinIcon />
          <span className="truncate">{name}</span>
        </p>
      </div>

      {memory?.note?.trim() && (
        <p className="mt-3 whitespace-pre-wrap text-[0.95rem] font-light leading-relaxed text-graphite">{memory.note}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[0.78rem] text-graphite">
        {shared ? (
          <span className="rounded-full bg-[#d7ebc8] px-2.5 py-1">{cc.diary.published}</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 ring-1 ring-graphite/10">
            <LockIcon />
            {cc.addPast.onlyMe}
          </span>
        )}
        {entry.kind === 'visit' ? (
          <span>
            <span aria-hidden className="touchpoint-mark mr-1">:)))</span>
            {cc.diary.verifiedBadge}
            {entry.visit.is_test && <span className="ml-1 text-graphite-faint">· {copy.moments.test}</span>}
          </span>
        ) : (
          <span className="text-graphite-soft">{cc.diary.pastBadge}</span>
        )}
        {kind && (
          <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-graphite/10">
            {cc.addPast.proposeKinds[kind]}
          </span>
        )}
        {memory?.mood && <Mood mood={memory.mood} label={copy.memory.moods[memory.mood]} />}
      </div>
      </div>
      {hasPhotos && <RowPrint src={photos[0] ?? null} count={photos.length} />}
      </Link>

      {/* The other photos, all of them, in a row under the entry. */}
      {photos.length > 1 && (
        <ul aria-label={cc.journal.photos(photos.length)} className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {photos.slice(1).map((src, i) => (
            <li key={i} className="size-16 shrink-0 overflow-hidden rounded-[3px] bg-[#ebe3d6] p-[2px] shadow-[0_0_0_0.5px_rgba(51,48,43,0.1),0_1px_2px_rgba(62,52,40,0.12)]">
              {src && <img src={src} alt="" loading="lazy" decoding="async" className="size-full rounded-[2px] object-cover" />}
            </li>
          ))}
        </ul>
      )}

      {deleting === 'confirm' || deleting === 'busy' ? (
        <div className="mt-3 rounded-xl bg-white/80 p-3.5 ring-1 ring-graphite/10">
          <p className="text-[0.8rem] text-graphite">{entry.kind === 'past' ? cc.diary.deleteConfirm : cc.diary.clearConfirm}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={deleting === 'busy'} onClick={() => void remove()} className="min-h-10 rounded-full bg-[#a0442c] px-4 text-[0.78rem] text-white disabled:opacity-50">
              {deleting === 'busy' ? cc.diary.deleting : cc.diary.remove}
            </button>
            <button type="button" onClick={() => setDeleting('idle')} className="min-h-10 rounded-full px-4 text-[0.78rem] text-graphite ring-1 ring-graphite/20">
              {cc.pastForm.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.86rem]">
          {written ? (
            <TextLink to={writeHref}>{cc.diary.edit}</TextLink>
          ) : (
            <TextLink to={writeHref}>{cc.diary.writeMemory}</TextLink>
          )}
          {mapHref && <TextLink to={mapHref}>{cc.diary.seeMap}</TextLink>}
          {(entry.kind === 'past' || written || hasPhotos) && (
            <button type="button" onClick={() => setDeleting('confirm')} className="text-[#c4564a] underline decoration-[#c4564a]/40 underline-offset-4">
              {cc.diary.remove}
            </button>
          )}
        </div>
      )}
      {deleting === 'failed' && <p role="alert" className="mt-2 text-[0.72rem] text-[#a0442c]">{cc.diary.deleteFailed}</p>}

      <div className="mt-6 flex items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-graphite/15" />
        <img src="/logo/linka-logo.svg" alt="" className="h-3.5 w-auto opacity-35" />
      </div>
    </article>
  )
}

/** The entry's photo on the right, as a small taped print; several lie as a stack. */
function RowPrint({ src, count }: { src: string | null; count: number }) {
  const behind = Math.min(Math.max(count - 1, 0), 2)
  return (
    <span aria-hidden className="relative mt-1 block size-[4.5rem] shrink-0 rotate-[2deg]">
      {Array.from({ length: behind }, (_, i) => (
        <span
          key={i}
          className="absolute inset-0 rounded-[2px] bg-[#f1ebdf] shadow-[0_1px_2px_rgba(62,52,40,0.14)]"
          style={{ translate: `${4 + i * 3}px ${1 + i * 2}px`, rotate: `${6 + i * 5}deg` }}
        />
      ))}
      <span className="absolute inset-0 rounded-[2px] bg-[#fbf8f1] p-[3px] shadow-[0_0_0_0.5px_rgba(51,48,43,0.1),0_1px_2px_rgba(62,52,40,0.12),0_6px_12px_-6px_rgba(62,52,40,0.34)]">
        {src ? (
          <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className="block size-full object-cover" />
        ) : (
          <span className="block size-full bg-[#ebe3d6]" />
        )}
      </span>
      <span
        className="absolute -top-1.5 left-1/2 block h-3 w-8 -translate-x-1/2 -rotate-3"
        style={{ background: 'repeating-linear-gradient(90deg, rgba(240,214,140,0.72) 0 5px, rgba(240,214,140,0.58) 5px 7px)' }}
      />
    </span>
  )
}

function TextLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="text-graphite underline decoration-graphite/40 underline-offset-4">
      {children}
    </Link>
  )
}

function Mood({ mood, label }: { mood: Mood; label: string }) {
  return (
    <span>
      <span aria-hidden className="mr-0.5">{MOOD_EMOJI[mood]}</span>
      {label}
    </span>
  )
}

function placeChoices(entries: readonly JourneyEntry[], places: readonly { id: string; kind: string; name: string; nameLatin: string; locality: string | null; romanizedName: string | null }[], locale: string): { journal: PlaceChoice[]; searchable: PlaceChoice[] } {
  const byPlace = new Map<string, PlaceChoice>()
  for (const place of places) {
    if (place.kind !== 'destination') continue
    byPlace.set(place.id, {
      id: `place:${place.id}`,
      name: place.name,
      search: `${place.name} ${place.nameLatin} ${place.locality ?? ''} ${place.romanizedName ?? ''}`,
      proposal: false,
    })
  }
  const seen = new Set<string>()
  const proposals: PlaceChoice[] = []
  for (const entry of entries) {
    const key = placeKey(entry)
    if (!key || seen.has(key)) continue
    seen.add(key)
    if (key.startsWith('proposal:') && entry.kind === 'past' && entry.label?.trim()) {
      const name = entry.label.trim()
      proposals.push({ id: key, name, search: name, proposal: true })
    } else if (entry.place && !byPlace.has(entry.place.id)) {
      byPlace.set(entry.place.id, {
        id: key,
        name: entry.place.name,
        search: `${entry.place.name} ${entry.place.nameLatin} ${entry.place.locality ?? ''} ${entry.place.romanizedName ?? ''}`,
        proposal: false,
      })
    }
  }
  const byName = (a: PlaceChoice, b: PlaceChoice) => a.name.localeCompare(b.name, locale) || a.id.localeCompare(b.id)
  const journalPlaces = [...byPlace.values()].filter((item) => seen.has(item.id)).sort(byName)
  const proposalList = proposals.sort(byName)
  return {
    journal: [...journalPlaces, ...proposalList],
    searchable: [...byPlace.values(), ...proposalList].sort((a, b) => Number(a.proposal) - Number(b.proposal) || byName(a, b)),
  }
}

function placeKey(entry: JourneyEntry): string | null {
  if (entry.place) return `place:${entry.place.id}`
  if (entry.kind === 'past' && entry.label?.trim()) return `proposal:${entry.label.trim().toLowerCase()}`
  return null
}

function kindLabel(entry: JourneyEntry, cc: ReturnType<typeof useCommunityMessages>): string {
  const kind = proposalKindOf(entry.memory?.proposal_kind)
  return kind ? cc.addPast.proposeKinds[kind] : ''
}

function matchesQuery(entry: JourneyEntry, query: string, label: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const place = entry.place
  const blob = [place?.name, place?.nameLatin, place?.romanizedName, place?.locality, entry.kind === 'past' ? entry.label : '', entry.memory?.note, label]
    .filter(Boolean)
    .join('\n')
    .toLowerCase()
  return q.split(/\s+/).every((part) => blob.includes(part))
}

function ClearIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4">
      <path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function dayLabel(entry: JourneyEntry, locale: Locale): string {
  const iso = entryDate(entry)
  if (!iso) return ''
  const precision = entry.kind === 'past' ? entry.precision : 'day'
  const [year, month, day] = iso.split('-')
  const m = Number(month)
  const d = Number(day)
  if (precision === 'year') return year ?? ''
  if (locale === 'en') {
    const name = MONTHS_EN[(m || 1) - 1]
    return precision === 'month' ? `${name} ${year}` : `${d} ${name}`
  }
  if (precision === 'month') return `${m}月`
  return `${m}月${d}日`
}

function PinIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 text-graphite">
      <path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="11" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-3.5 text-[#e0a15a]">
      <rect x="6" y="11" width="12" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
