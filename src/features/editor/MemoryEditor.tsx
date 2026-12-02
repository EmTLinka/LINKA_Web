import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import BottomSheet from '@/components/ui/BottomSheet'
import { communityChanged } from '@/data/community'
import { memoriesChanged, suggestionsChanged, useMyPlaces, userPlaceSaved } from '@/data/journey'
import { usePlaces } from '@/data/places'
import { useAuth } from '@/features/auth/useAuth'
import { useSignInToAct } from '@/features/auth/useSignInToAct'
import PhotoArea from '@/features/editor/PhotoArea'
import PlacePicker from '@/features/editor/PlacePicker'
import { saveEntry, type EditorPhoto, type SaveOutcome, type UploadState } from '@/features/editor/saveMemory'
import SaveSuccess from '@/features/editor/SaveSuccess'
import { randomUUID } from '@/features/editor/uuid'
import { readPhotoMetadata } from '@/features/journal/photoMetadata'
import type { MemoryPhotoRow, MemoryRecord } from '@/features/memories/api'
import { localDateOf, storedDateOf, type Precision } from '@/features/memories/dates'
import { clearDraft, DRAFT_DAYS, writeDraft, type DraftPhoto, type MemoryDraft, type PlaceChoice } from '@/features/memories/editorDraft'
import { IDEA_MAX, type MemoryIdea } from '@/features/memories/extras'
import { fileProblem, MAX_PHOTOS } from '@/features/memories/limits'
import { locationGroups, NEAR_LINKA_METRES, NEAR_MINE_METRES, nearest } from '@/features/memories/location'
import { preparePhoto, randomName } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { formatDistance } from '@/features/places/nearby'
import { areaAt, countryAt, REGIONS, worldPathOf } from '@/features/world/geo/regions'
import { cn } from '@/lib/cn'
import { MOOD_EMOJI, MOODS, type Mood } from '@/lib/i18n/journeyMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

export type EditorStart =
  | { kind: 'new'; draft: MemoryDraft | null; memoryId: string; from: { place: string | null; mine: string | null } }
  | { kind: 'edit'; memory: MemoryRecord; idea: MemoryIdea | null; ideaUnknown: boolean }

type Fields = {
  place: PlaceChoice
  date: string
  precision: Precision
  mood: Mood | null
  note: string
  idea: string
  ideaConsent: boolean
  share: boolean
  propose: boolean
  proposeReason: string
}

type Problem = 'date' | 'content' | 'reason' | null

const PENDING: PlaceChoice = { kind: 'pending' }

function initialOf(start: EditorStart): { fields: Fields; photos: EditorPhoto[]; coverKey: string | null; later: DraftPhoto[] } {
  if (start.kind === 'edit') {
    const m = start.memory
    const photos = [...m.memory_photos].sort((a, b) => a.position - b.position)
    return {
      fields: {
        place: m.place_id
          ? { kind: 'linka', id: m.place_id }
          : m.user_place_id
            ? { kind: 'mine', id: m.user_place_id }
            : m.place_label
              ? { kind: 'label', name: m.place_label }
              : PENDING,
        date: m.remembered_on ?? '',
        precision: (m.date_precision as Precision) ?? 'day',
        mood: m.mood ?? null,
        note: m.note ?? '',
        idea: start.idea?.body ?? '',
        ideaConsent: start.idea?.share_consent ?? false,
        share: m.visibility === 'public',
        propose: false,
        proposeReason: '',
      },
      photos: photos.map((row) => ({ kind: 'kept', key: row.id, row })),
      coverKey: m.cover_photo_id ?? photos[0]?.id ?? null,
      later: [],
    }
  }
  const d = start.draft
  return {
    fields: {
      place: d?.place ?? PENDING,
      date: d?.date ?? '',
      precision: d?.precision ?? 'day',
      mood: (d?.mood as Mood | null) ?? null,
      note: d?.note ?? '',
      idea: d?.idea ?? '',
      ideaConsent: d?.ideaConsent ?? false,
      share: d?.share ?? false,
      propose: d?.propose ?? false,
      proposeReason: d?.proposeReason ?? '',
    },
    photos: (d?.photos ?? []).map((p) => ({ kind: 'new', ...p })),
    coverKey: d?.coverKey ?? null,
    later: d?.later ?? [],
  }
}

function areaNameOf(point: { lat: number; lng: number }): string | null {
  const country = countryAt(REGIONS, point)
  return country ? (areaAt(country.areas, point)?.name ?? country.name) : null
}

/** The photos set aside, as the start of the next entry. */
function nextDraft(photos: DraftPhoto[], owner: string | null): MemoryDraft {
  return {
    memoryId: randomUUID(), owner, savedAt: Date.now(),
    photos, coverKey: photos[0].key, place: PENDING,
    date: photos.find((p) => p.takenOn)?.takenOn ?? '', precision: 'day', mood: null, note: '',
    idea: '', ideaConsent: false, share: false, propose: false, proposeReason: '', later: [],
  }
}

/** Object URLs for the photographs still on this device. */
function useLocalUrls(photos: readonly EditorPhoto[]): Record<string, string> {
  const fresh = photos.filter((p) => p.kind === 'new')
  const keys = fresh.map((p) => p.key).join('|')
  const latest = useRef(fresh)
  useEffect(() => {
    latest.current = fresh
  })
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    const made: Record<string, string> = {}
    for (const p of latest.current) made[p.key] = URL.createObjectURL(new Blob([p.data], { type: 'image/jpeg' }))
    setUrls(made)
    return () => Object.values(made).forEach((url) => URL.revokeObjectURL(url))
  }, [keys])
  return urls
}

export default function MemoryEditor({ start, onRestart }: { start: EditorStart; onRestart?: () => void }) {
  const t = useMemoryMessages().editor
  const picker = useMemoryMessages().picker
  const copy = useMessages()
  const { locale } = useLocale()
  const { user } = useAuth()
  const signIn = useSignInToAct()
  const navigate = useNavigate()
  const { index } = usePlaces()
  const myPlaces = useMyPlaces()
  const existing = start.kind === 'edit' ? start.memory : null
  const [initial] = useState(() => initialOf(start))

  const [fields, setFields] = useState<Fields>(initial.fields)
  const [photos, setPhotos] = useState<EditorPhoto[]>(initial.photos)
  const [coverKey, setCoverKey] = useState<string | null>(initial.coverKey)
  const [later, setLater] = useState<DraftPhoto[]>(initial.later)
  const [removed, setRemoved] = useState<MemoryPhotoRow[]>([])
  const [preparing, setPreparing] = useState(false)
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [dateFromPhoto, setDateFromPhoto] = useState(false)
  const [spreadKept, setSpreadKept] = useState(false)
  const [picking, setPicking] = useState(false)
  const [ideaOpen, setIdeaOpen] = useState(Boolean(initial.fields.idea))
  const [problem, setProblem] = useState<Problem>(null)
  const [login, setLogin] = useState<'closed' | 'open' | 'unkept'>('closed')
  const [saving, setSaving] = useState(false)
  const [uploads, setUploads] = useState<Record<string, UploadState>>({})
  const [failure, setFailure] = useState<{ message: string; photos: string[] } | null>(null)
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null)
  /** After a first attempt created the entry, "Try again" edits that entry. */
  const [savedSoFar, setSavedSoFar] = useState<MemoryRecord | null>(existing)
  const [restored, setRestored] = useState(() => start.kind === 'new' && Boolean(start.draft))
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const inFlight = useRef(false)

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((f) => ({ ...f, [key]: value }))
    setProblem(null)
  }

  // "Add a memory of this place" arrives with it chosen.
  const [prefilled, setPrefilled] = useState(false)
  if (start.kind === 'new' && !prefilled && index) {
    setPrefilled(true)
    const linka = start.from.place ? index.bySlug.get(start.from.place) : null
    if (fields.place.kind === 'pending' && linka?.kind === 'destination') setFields((f) => ({ ...f, place: { kind: 'linka', id: linka.id } }))
    else if (fields.place.kind === 'pending' && start.from.mine) setFields((f) => ({ ...f, place: { kind: 'mine', id: start.from.mine! } }))
  }

  // ─── the draft ────────────────────────────────────────────────────────────
  const draft = useMemo<MemoryDraft | null>(() => {
    if (start.kind !== 'new') return null
    return {
      memoryId: start.memoryId,
      owner: user?.id ?? null,
      savedAt: 0,
      ...fields,
      photos: photos.flatMap((p) => (p.kind === 'new' ? [p] : [])),
      coverKey,
      later,
    }
  }, [start, user, fields, photos, coverKey, later])

  const worthKeeping = Boolean(draft && (draft.photos.length || draft.later.length || draft.note.trim() || draft.idea.trim() || draft.date || draft.mood || draft.place.kind === 'new'))

  useEffect(() => {
    if (!draft || outcome) return
    const timer = window.setTimeout(() => {
      if (worthKeeping) void writeDraft({ ...draft, savedAt: Date.now() })
      else void clearDraft()
    }, 250)
    return () => window.clearTimeout(timer)
  }, [draft, worthKeeping, outcome])

  // ─── photographs ──────────────────────────────────────────────────────────
  const localUrls = useLocalUrls(photos)
  const signed = usePhotoUrls(useMemo(() => photos.flatMap((p) => (p.kind === 'kept' ? [p.row] : [])), [photos]), { thumbs: false })
  const urls = useMemo(
    () => Object.fromEntries(photos.map((p) => [p.key, p.kind === 'new' ? localUrls[p.key] : signed[p.row.storage_path]])),
    [photos, localUrls, signed],
  )

  async function addPhotos(files: File[]) {
    setProblem(null)
    const errors: string[] = []
    const room = MAX_PHOTOS - photos.length
    if (files.length > room) errors.push(t.tooMany(MAX_PHOTOS))
    setPreparing(true)
    const added: DraftPhoto[] = []
    // One at a time: phones run out of canvas memory otherwise.
    for (const file of files.slice(0, Math.max(0, room))) {
      const bad = fileProblem(file)
      if (bad) {
        errors.push(bad === 'type' ? t.typeError(file.name) : t.sizeError(file.name))
        continue
      }
      try {
        // Date and position are read from the original, before re-encoding drops them.
        const meta = await readPhotoMetadata(file)
        const ready = await preparePhoto(file)
        added.push({
          key: randomName(),
          data: await ready.blob.arrayBuffer(),
          thumb: ready.thumb ? await ready.thumb.arrayBuffer() : null,
          width: ready.width,
          height: ready.height,
          takenOn: meta.takenOn,
          coords: meta.coords,
        })
      } catch {
        errors.push(t.readError(file.name))
      }
    }
    setFileErrors(errors)
    setPreparing(false)
    if (!added.length) return
    setPhotos((list) => [...list, ...added.map((p) => ({ kind: 'new' as const, ...p }))].slice(0, MAX_PHOTOS))
    setCoverKey((key) => key ?? added[0].key)
    setSpreadKept(false)
    const taken = added.find((p) => p.takenOn && storedDateOf(p.takenOn, 'day'))?.takenOn
    if (taken) {
      setFields((f) => {
        if (f.date) return f
        setDateFromPhoto(true)
        return { ...f, date: taken, precision: 'day' }
      })
    }
  }

  function removePhoto(key: string) {
    const gone = photos.find((p) => p.key === key)
    if (gone?.kind === 'kept') setRemoved((list) => [...list, gone.row])
    const next = photos.filter((p) => p.key !== key)
    setPhotos(next)
    if (coverKey === key) setCoverKey(next[0]?.key ?? null)
  }

  // ─── the place ────────────────────────────────────────────────────────────
  const destinations = useMemo(() => (index?.all ?? []).filter((p) => p.kind === 'destination'), [index])
  const own = useMemo(() => myPlaces.data ?? [], [myPlaces.data])
  const linkaPlace = fields.place.kind === 'linka' ? (index?.byId.get(fields.place.id) ?? null) : null
  const ownId = fields.place.kind === 'mine' ? fields.place.id : null
  const ownPlace = ownId ? (own.find((p) => p.id === ownId) ?? null) : null
  const placeName =
    fields.place.kind === 'linka'
      ? (linkaPlace?.name ?? '')
      : fields.place.kind === 'mine'
        ? (ownPlace?.name ?? existing?.place_label ?? '')
        : fields.place.kind === 'new' || fields.place.kind === 'label'
          ? fields.place.name
          : ''
  const point =
    linkaPlace
      ? { lat: linkaPlace.lat, lng: linkaPlace.lng }
      : fields.place.kind === 'new' && fields.place.lat !== null && fields.place.lng !== null
        ? { lat: fields.place.lat, lng: fields.place.lng }
        : ownPlace && ownPlace.latitude !== null && ownPlace.longitude !== null
          ? { lat: ownPlace.latitude, lng: ownPlace.longitude }
          : null

  const fresh = photos.flatMap((p) => (p.kind === 'new' ? [p] : []))
  const groups = locationGroups(fresh)
  // The cover's own spot leads, else the one most photos share.
  const main = groups.find((g) => g.photos.some((p) => p.key === coverKey)) ?? groups[0] ?? null
  const elsewhere = groups.filter((g) => g !== main).flatMap((g) => g.photos)
  const candidates = main
    ? [
        ...nearest(main.at, destinations, NEAR_LINKA_METRES).slice(0, 2).map((c) => ({ key: c.place.id, name: c.place.name, metres: c.metres, choice: { kind: 'linka' as const, id: c.place.id } })),
        ...nearest(main.at, own.flatMap((p) => (p.latitude === null || p.longitude === null ? [] : [{ ...p, lat: p.latitude, lng: p.longitude }])), NEAR_MINE_METRES)
          .slice(0, 2)
          .map((c) => ({ key: c.place.id, name: c.place.name, metres: c.metres, choice: { kind: 'mine' as const, id: c.place.id } })),
      ]
    : []

  function splitElsewhere() {
    const keys = new Set(elsewhere.map((p) => p.key))
    setLater((list) => [...list, ...elsewhere])
    const next = photos.filter((p) => !keys.has(p.key))
    setPhotos(next)
    if (coverKey && keys.has(coverKey)) setCoverKey(next[0]?.key ?? null)
  }

  const shareable = fields.place.kind === 'linka'
  const ownChoice = fields.place.kind === 'new' || fields.place.kind === 'mine'
  const alreadyProposed = Boolean(ownPlace?.suggestion_id)
  const proposable = ownChoice && point !== null && !alreadyProposed

  // ─── saving ───────────────────────────────────────────────────────────────
  function check(): Problem {
    if (!storedDateOf(fields.date, fields.precision)) return 'date'
    if (photos.length === 0 && !fields.note.trim()) return 'content'
    if (proposable && fields.propose && !fields.proposeReason.trim()) return 'reason'
    return null
  }

  async function save(options: { photos?: EditorPhoto[] } = {}) {
    if (inFlight.current || preparing) return
    const found = check()
    setProblem(found)
    if (found) {
      document.getElementById(`field-${found}`)?.scrollIntoView({ block: 'center' })
      return
    }
    if (!user) {
      const kept = draft ? await writeDraft({ ...draft, savedAt: Date.now() }) : false
      setLogin(kept ? 'open' : 'unkept')
      return
    }
    inFlight.current = true
    setSaving(true)
    setFailure(null)
    const list = options.photos ?? photos
    setUploads(Object.fromEntries(list.filter((p) => p.kind === 'new').map((p) => [p.key, 'waiting'])))
    try {
      const result = await saveEntry(
        {
          existing: savedSoFar,
          memoryId: existing?.id ?? (start.kind === 'new' ? start.memoryId : randomUUID()),
          place: fields.place,
          ownPlace,
          placeName: placeName || null,
          rememberedOn: storedDateOf(fields.date, fields.precision)!,
          precision: fields.precision,
          note: fields.note,
          mood: fields.mood,
          photos: list,
          coverKey,
          removed,
          idea: fields.idea,
          ideaConsent: fields.ideaConsent,
          skipIdea: start.kind === 'edit' && start.ideaUnknown && !fields.idea.trim(),
          share: fields.share && shareable,
          propose: fields.propose && proposable,
          proposeReason: fields.proposeReason,
          // A proposal needs an area in words: the map region its point is in, else its name.
          area: (point ? areaNameOf(point) : null) ?? placeName,
          locale,
        },
        (key, state) => setUploads((u) => ({ ...u, [key]: state })),
      )
      setSavedSoFar(result.memory)
      memoriesChanged(user.id)
      if (result.createdPlace) userPlaceSaved(user.id, result.createdPlace)
      if (result.proposal === 'sent') {
        suggestionsChanged(user.id)
        communityChanged(user.id)
      }
      if (result.failedPhotos.length > 0) {
        setFailure({ message: t.failedPhotos(result.failedPhotos.length), photos: result.failedPhotos })
        return
      }
      if (result.ideaFailed || result.shareFailed) {
        // The entry itself is saved; what did not happen is said, and can be tried again.
        setFailure({ message: [result.ideaFailed && t.failedIdea, result.shareFailed && t.failedShare].filter(Boolean).join(' '), photos: [] })
        return
      }
      await clearDraft()
      if (existing) navigate(`/moments/${result.memory.id}`, { replace: true })
      else setOutcome(result)
    } catch (error) {
      const limited = (error as { code?: string } | null)?.code === 'PT429'
      setFailure({ message: limited ? t.rateLimited : t.failed, photos: [] })
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  function finishWithout() {
    if (!failure) return
    const kept = photos.filter((p) => !failure.photos.includes(p.key))
    setPhotos(kept)
    if (coverKey && failure.photos.includes(coverKey)) setCoverKey(kept[0]?.key ?? null)
    void save({ photos: kept })
  }

  async function discard() {
    await clearDraft()
    onRestart?.()
  }

  if (outcome && start.kind === 'new') {
    const where = fields.place.kind === 'linka' ? `linka:${fields.place.id}` : outcome.memory.user_place_id ? `mine:${outcome.memory.user_place_id}` : null
    return (
      <SaveSuccess
        outcome={outcome}
        mapPlace={point && where ? { key: where, path: worldPathOf(point) } : null}
        sado={point ? worldPathOf(point)[1] === 'sado' : false}
        laterCount={later.length}
        onAgain={async () => {
          if (later.length > 0) await writeDraft(nextDraft(later, user?.id ?? null))
          onRestart?.()
        }}
      />
    )
  }

  const uploading = Object.values(uploads)
  const done = uploading.filter((s) => s === 'done').length
  const field = 'block w-full rounded-xl bg-white/85 px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 placeholder:text-graphite-faint focus:ring-graphite/35'
  const row = 'flex min-h-14 items-center gap-3 border-b border-graphite/10'
  const alert = 'mt-2 text-[0.74rem] text-[#a0442c]'

  return (
    <form
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault()
        void save()
      }}
    >
      {restored && (
        <div role="status" className="mb-3 rounded-xl bg-[#fbf3de] px-3.5 py-3 text-[0.72rem] leading-snug ring-1 ring-[#e8d49a]">
          <p>{t.restored(DRAFT_DAYS)}</p>
          {confirmDiscard ? (
            <div className="mt-2">
              <p>{t.discardConfirm}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => void discard()} className="min-h-10 rounded-full bg-[#a0442c] px-4 text-white">{t.discardYes}</button>
                <button type="button" onClick={() => setConfirmDiscard(false)} className="min-h-10 rounded-full px-4 ring-1 ring-graphite/20">{t.cancel}</button>
              </div>
            </div>
          ) : (
            <div className="flex gap-4">
              <button type="button" onClick={() => setConfirmDiscard(true)} className="min-h-9 underline underline-offset-4">{t.discard}</button>
              <button type="button" onClick={() => setRestored(false)} className="min-h-9 text-graphite-soft">✕</button>
            </div>
          )}
        </div>
      )}

      <fieldset disabled={saving} className="min-w-0">
        <div id="field-content">
          <PhotoArea
            photos={photos}
            urls={urls}
            coverKey={coverKey}
            uploads={uploads}
            preparing={preparing}
            disabled={saving}
            onAdd={(files) => void addPhotos(files)}
            onCover={setCoverKey}
            onRemove={removePhoto}
          />
        </div>
        {fileErrors.length > 0 && (
          <ul role="alert" className={alert}>
            {fileErrors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        {later.length > 0 && <p className="mt-2 text-[0.7rem] text-graphite-soft">{t.laterKept(later.length)}</p>}

        {elsewhere.length > 0 && !spreadKept && (
          <div role="alert" className="mt-3 rounded-xl bg-[#fbf3de] px-3.5 py-3 ring-1 ring-[#e8d49a]">
            <p className="text-[0.76rem] leading-snug">{t.spread}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={splitElsewhere} className="min-h-10 rounded-full bg-graphite px-4 text-[0.74rem] text-paper-lit">{t.spreadSplit(elsewhere.length)}</button>
              <button type="button" onClick={() => setSpreadKept(true)} className="min-h-10 rounded-full px-4 text-[0.74rem] ring-1 ring-graphite/20">{t.spreadKeep}</button>
            </div>
          </div>
        )}

        <div className="mt-4">
          <div className={row}>
            <svg aria-hidden viewBox="0 0 16 20" className="h-5 w-4 shrink-0 text-graphite-soft">
              <path d="M8 19s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0C1.5 13 8 19 8 19Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span className="sr-only">{t.placeLabel}</span>
            <button type="button" data-place onClick={() => setPicking(true)} className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left outline-none focus-visible:ring-1 focus-visible:ring-graphite/40">
              <span lang="ja" className={cn('truncate text-[0.94rem]', fields.place.kind === 'pending' && 'text-graphite-soft')}>
                {fields.place.kind === 'pending' ? t.addPlace : placeName}
              </span>
              <span className="shrink-0 text-[0.76rem] text-graphite-soft">{fields.place.kind === 'pending' ? '›' : `${t.change} ›`}</span>
            </button>
          </div>

          {fields.place.kind === 'pending' && main && (
            <div className="mt-2 rounded-xl bg-mist/60 px-3.5 py-3">
              <p className="text-[0.7rem] leading-snug text-graphite-soft">{t.fromPhoto}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {candidates.map((c) => (
                  <button key={c.key} type="button" lang="ja" onClick={() => set('place', c.choice)} className="min-h-11 rounded-full bg-paper-lit px-3.5 text-[0.78rem] ring-1 ring-graphite/15">
                    {c.name} · {formatDistance(c.metres, locale)}
                  </button>
                ))}
                <button type="button" onClick={() => setPicking(true)} className="min-h-11 rounded-full px-3.5 text-[0.76rem] ring-1 ring-graphite/20">
                  {t.newHere}
                </button>
              </div>
            </div>
          )}
          {fields.place.kind === 'pending' && !main && fresh.length > 0 && <p className="mt-2 text-[0.7rem] leading-snug text-graphite-faint">{t.noLocation}</p>}

          <div id="field-date" className={row}>
            <svg aria-hidden viewBox="0 0 18 18" className="size-[1.1rem] shrink-0 text-graphite-soft">
              <path d="M2 4h14v12H2zM2 7.500h14M5.500 2v3.500M12.500 2v3.500" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <input
              aria-label={t.dateLabel}
              aria-invalid={problem === 'date'}
              type={fields.precision === 'day' ? 'date' : fields.precision === 'month' ? 'month' : 'number'}
              inputMode={fields.precision === 'year' ? 'numeric' : undefined}
              value={fields.precision === 'day' ? fields.date : fields.precision === 'month' ? fields.date.slice(0, 7) : fields.date.slice(0, 4)}
              onChange={(e) => {
                set('date', e.target.value)
                setDateFromPhoto(false)
              }}
              min={fields.precision === 'year' ? 1900 : undefined}
              max={fields.precision === 'year' ? localDateOf().slice(0, 4) : fields.precision === 'day' ? localDateOf() : localDateOf().slice(0, 7)}
              placeholder={fields.precision === 'year' ? 'YYYY' : fields.precision === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD'}
              className="min-h-12 min-w-0 flex-1 bg-transparent text-[16px] font-light outline-none focus-visible:ring-1 focus-visible:ring-graphite/40"
            />
            <div role="group" aria-label={t.dateLabel} className="flex shrink-0 rounded-full bg-graphite/[0.05] p-0.5">
              {(['day', 'month', 'year'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={fields.precision === p}
                  onClick={() => set('precision', p)}
                  className={cn('min-h-9 min-w-9 rounded-full px-2 text-[0.68rem]', fields.precision === p ? 'bg-graphite text-paper-lit' : 'text-graphite-soft')}
                >
                  {t.precision[p]}
                </button>
              ))}
            </div>
          </div>
          {problem === 'date' ? (
            <p role="alert" className={alert}>{fields.date ? t.dateInvalid : t.dateConfirm}</p>
          ) : (
            dateFromPhoto && <p className="mt-1.5 text-[0.68rem] text-graphite-faint">{t.dateFromPhoto}</p>
          )}
        </div>

        <textarea
          aria-label={t.noteLabel}
          value={fields.note}
          onChange={(e) => set('note', e.target.value)}
          maxLength={4000}
          rows={4}
          placeholder={t.notePlaceholder}
          className={cn(field, 'mt-4 resize-y leading-relaxed')}
        />
        {problem === 'content' && <p role="alert" className={alert}>{t.needContent}</p>}

        <div role="radiogroup" aria-label={t.moodLabel} className="mt-2 flex items-center justify-between gap-1">
          {MOODS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={fields.mood === option}
              aria-label={copy.memory.moods[option]}
              title={copy.memory.moods[option]}
              onClick={() => set('mood', fields.mood === option ? null : option)}
              className={cn('flex size-11 items-center justify-center rounded-full text-[1.15rem] outline-none focus-visible:ring-2 focus-visible:ring-graphite/40', fields.mood === option ? 'bg-sun/80 ring-1 ring-[#e8d49a]' : 'opacity-70')}
            >
              <span aria-hidden>{MOOD_EMOJI[option]}</span>
            </button>
          ))}
        </div>

        <section className="mt-4 rounded-2xl bg-mist/60">
          <button type="button" aria-expanded={ideaOpen} onClick={() => setIdeaOpen((v) => !v)} className="flex min-h-12 w-full items-center gap-2.5 px-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-graphite/40">
            <svg aria-hidden viewBox="0 0 16 18" className="h-[1.1rem] w-4 shrink-0">
              <path d="M5.500 12.500C4 11.300 3 9.800 3 7.800a5 5 0 0 1 10 0c0 2-1 3.500-2.500 4.700V14h-5zM6 16.500h4" fill="none" stroke="currentColor" strokeWidth="1.100" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <span className="flex-1 text-[0.84rem]">{t.ideaTitle}</span>
            <span aria-hidden className={cn('text-graphite-soft transition-transform', ideaOpen ? '-rotate-90' : 'rotate-90')}>›</span>
          </button>
          {ideaOpen && (
            <div className="px-3.5 pb-3.5">
              <p className="text-[0.74rem] leading-snug text-graphite-soft">{t.ideaLead}</p>
              <textarea
                aria-label={t.ideaTitle}
                value={fields.idea}
                onChange={(e) => set('idea', e.target.value)}
                maxLength={IDEA_MAX}
                rows={2}
                placeholder={t.ideaExamples[0]}
                className={cn(field, 'mt-2')}
              />
              <details className="mt-1 text-[0.68rem] text-graphite-soft">
                <summary className="min-h-9 cursor-pointer py-2">{t.ideaExamplesLabel}</summary>
                <ul className="space-y-1 pb-1">
                  {t.ideaExamples.map((e) => <li key={e}>・{e}</li>)}
                </ul>
              </details>
              <p className="text-[0.66rem] leading-snug text-graphite-faint">{t.ideaPrivate}</p>
            </div>
          )}
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label className="flex items-center gap-2">
            <span aria-hidden>🔒</span>
            <span className="sr-only">{t.visibilityLabel}</span>
            <select
              value={fields.share && shareable ? 'public' : 'private'}
              onChange={(e) => set('share', e.target.value === 'public')}
              className="min-h-11 rounded-full bg-white/85 px-3 text-[16px] font-light ring-1 ring-graphite/15 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
            >
              <option value="private">{t.onlyMe}</option>
              <option value="public" disabled={!shareable}>{t.shareAll}</option>
            </select>
          </label>
          {!existing && (
          <label className={cn('flex min-h-11 items-center gap-2 text-[0.76rem]', !fields.idea.trim() && 'text-graphite-faint')}>
            <input
              type="checkbox"
              checked={fields.ideaConsent && Boolean(fields.idea.trim())}
              disabled={!fields.idea.trim()}
              onChange={(e) => set('ideaConsent', e.target.checked)}
              className="size-4 accent-graphite"
            />
            {t.ideaConsent}
          </label>
          )}
        </div>
        {fields.idea.trim() && <p className="mt-1 text-[0.66rem] leading-snug text-graphite-soft">{t.ideaConsentExplain}</p>}
        {fields.share && shareable && (
          <p className="mt-2 text-[0.68rem] leading-snug text-graphite-soft">
            {existing?.visibility === 'public' && existing.share_note === false ? copy.memory.shared : t.shareExplain}
          </p>
        )}
        {!shareable && fields.place.kind !== 'pending' && <p className="mt-2 text-[0.66rem] text-graphite-faint">{t.shareNeedsPlace}</p>}

        {ownChoice && !alreadyProposed && (
          <div className="mt-3 rounded-xl px-3.5 py-2 ring-1 ring-graphite/12">
            <label className={cn('flex min-h-11 items-center gap-2.5 text-[0.82rem]', !proposable && 'text-graphite-faint')}>
              <input type="checkbox" checked={fields.propose && proposable} disabled={!proposable} onChange={(e) => set('propose', e.target.checked)} className="size-4 accent-graphite" />
              {t.propose}
            </label>
            <p className="pb-1 text-[0.66rem] leading-snug text-graphite-soft">{proposable ? t.proposeExplain : t.proposeNeedsPoint}</p>
            {proposable && fields.propose && (
              <div id="field-reason" className="pb-1.5">
                <input
                  aria-label={t.proposeReason}
                  aria-invalid={problem === 'reason'}
                  value={fields.proposeReason}
                  onChange={(e) => set('proposeReason', e.target.value)}
                  maxLength={500}
                  placeholder={t.proposeReason}
                  className={field}
                />
                {problem === 'reason' && <p role="alert" className={alert}>{t.proposeReasonNeeded}</p>}
              </div>
            )}
          </div>
        )}
      </fieldset>

      {failure && (
        <div role="alert" className="mt-4 rounded-xl bg-[#a0442c]/[0.07] px-3.5 py-3 ring-1 ring-[#a0442c]/25">
          <p className="text-[0.78rem] text-[#a0442c]">{failure.message}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => void save()} className="min-h-11 rounded-full bg-graphite px-4 text-[0.76rem] text-paper-lit">{t.retry}</button>
            {failure.photos.length > 0 && (
              <button type="button" onClick={finishWithout} className="min-h-11 rounded-full px-4 text-[0.76rem] ring-1 ring-graphite/25">{t.finishWithout}</button>
            )}
          </div>
        </div>
      )}

      <button type="submit" disabled={saving || preparing} className="mt-5 min-h-13 w-full rounded-full bg-graphite text-[0.94rem] tracking-[0.1em] text-paper-lit outline-none focus-visible:ring-2 focus-visible:ring-graphite/40 disabled:opacity-50">
        {saving ? (uploading.length > 0 && done < uploading.length ? t.uploading(done, uploading.length) : t.saving) : existing ? t.saveChanges : t.save}
      </button>
      {saving && uploading.length > 0 && (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={uploading.length} aria-valuenow={done} className="mt-3 h-1 overflow-hidden rounded-full bg-graphite/10">
          <div className="h-full bg-graphite/60 transition-[width] duration-300" style={{ width: `${(done / uploading.length) * 100}%` }} />
        </div>
      )}
      {!user && <p className="mt-3 text-center text-[0.72rem] text-graphite-soft">{t.loginOnSave}</p>}

      {picking && (
        <PlacePicker
          places={destinations}
          mine={own}
          near={fields.place.kind === 'pending' ? (main?.at ?? null) : null}
          onClose={() => setPicking(false)}
          onChoose={(choice) => {
            set('place', choice)
            setPicking(false)
          }}
        />
      )}

      {login !== 'closed' && (
        <BottomSheet title={t.loginTitle} closeLabel={picker.close} onClose={() => setLogin('closed')}>
          <p className="text-[0.8rem] leading-relaxed text-graphite-soft">{login === 'open' ? t.loginBody(DRAFT_DAYS) : t.cannotKeep}</p>
          <button type="button" onClick={() => signIn('/auth/signup')} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-graphite text-[0.86rem] text-paper-lit">{t.signUp}</button>
          <button type="button" onClick={() => signIn('/auth/signin')} className="mt-2 flex h-12 w-full items-center justify-center rounded-full text-[0.86rem] ring-1 ring-graphite/20">{t.signIn}</button>
          <button type="button" onClick={() => setLogin('closed')} className="mt-1 min-h-11 w-full text-[0.78rem] text-graphite-soft underline underline-offset-4">{t.keepEditing}</button>
        </BottomSheet>
      )}
    </form>
  )
}
