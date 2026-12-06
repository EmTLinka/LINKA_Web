import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import LanguageSwitcher from '@/components/ui/LanguageSwitcher'
import { memorySaved, suggestionsChanged, useMyMemories } from '@/data/journey'
import { usePlaces, type PlaceIndex } from '@/data/places'
import { useResource } from '@/data/store'
import { useAuth } from '@/features/auth/useAuth'
import type { TrayPhoto } from '@/features/journal/components/PhotoTray'
import { readPhotoMetadata } from '@/features/journal/photoMetadata'
import { checkpointSequences, type Checkpoint, type SequenceCandidate } from '@/features/journey/checkpointOrder'
import { PROPOSAL_KINDS, proposalKindOf, type ProposalKind } from '@/features/journey/proposalKind'
import { proposalAnchor } from '@/features/journey/proposalPin'
import { addSuggestionPhoto, submitSuggestion, fetchSuggestionPoint } from '@/features/community/api'
import SadoSketch from '@/features/community/components/SadoSketch'
import { onSketch, pointOnSketch } from '@/features/community/components/sketchProjection'
import SignInGate from '@/features/journey/SignInGate'
import { addMemoryPhoto, savePastMemory, type MemoryRecord } from '@/features/memories/api'
import { fetchCheckpoints } from '@/features/places/api'
import { discardMemoryDraft, loadDraftPhotos, writeMemoryDraftPhotos, writeMemoryDraftText, type MemoryDraftText } from '@/features/memories/draft'
import { useMemoryDraft, usePersistMemoryDraft } from '@/features/memories/useMemoryDraft'
import { addressOf } from '@/features/places/addressOf'
import { formatDistance, straightLineMeters } from '@/features/places/nearby'
import { worldHref, worldPathOf } from '@/features/world/geo/regions'
import type { HomeArrivalState } from '@/features/home/screens/HomeScreen'
import { useGoBack } from '@/hooks/useGoBack'
import AppShell from '@/layouts/AppShell'
import { cn } from '@/lib/cn'
import { MOOD_EMOJI, MOODS, type Mood } from '@/lib/i18n/journeyMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { formatCalendarDate, type Locale } from '@/lib/i18n/locale'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMessages } from '@/lib/i18n/useMessages'

/** A photo's position is only a hint if a LINKA place is this close. */
const NEAR_METRES = 3000
/** Matches memories.idea: one short line, not the diary. */
const IDEA_MAX = 200
const d = new Date()
const TODAY = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

type Picked = TrayPhoto & { file: File }
/** What a photo said: its date, and its position — matched to a LINKA place when shown, not when read. */
type Hint = { takenOn: string | null; coords: { lat: number; lng: number } | null }
/** One uploaded photo's clock and position, kept so a set of them can suggest a checkpoint order. */
type PhotoFix = { key: string; takenAt: string | null; coords: { lat: number; lng: number } | null }
type Precision = 'day' | 'month' | 'year'

/** As many photos as the Suggest form takes. */
const SUGGESTION_PHOTOS = 6

/**
 * /moments/new and /moments/:id/edit — a journal entry: a place and a time
 * the person records themselves, a trip from years ago or one without a
 * Touch Point.
 *
 *   photos (optional) → what they carry is read ON THIS DEVICE. A nearby
 *   LINKA place replaces the place field, even when one was already chosen.
 *   The capture date fills in only when that field is still empty. Several
 *   photos, each with a time and a position, also suggest an order of nearby
 *   checkpoints. The place list is the usual way to choose. If it is not
 *   there, a map of Sado can suggest a new place. A photo taken on the island
 *   drops the mark; otherwise the map stays empty until they tap it. The
 *   list hides, and only their own name for it stays with the mark.
 *   Afterwards the person can change the place. Only what they
 *   leave in the form is saved. The photos themselves are re-encoded before
 *   upload, so their EXIF (and GPS) never leaves the device.
 *
 * Saved as `kind = 'past'` with no visit — it does not count as a verified
 * place or change progress. A LINKA place chosen here colours the map.
 *
 * Until it is saved, a new entry stays on this device for 30 days. The globe
 * home says so, and opening the form again continues from that draft.
 */
/**
 * A draft belongs to the place it was written for. Arriving from a place page
 * for a different place starts empty, so the chosen place is what opens.
 * `undefined` means the places are still loading and the form must wait.
 */
function draftForNewEntry(
  draft: MemoryDraftText | null,
  fromPage: string | null,
  index: PlaceIndex | null,
  placesFailed: boolean,
): MemoryDraftText | null | undefined {
  if (!draft || !fromPage) return draft
  if (!index) return placesFailed ? null : undefined
  const place = index.bySlug.get(fromPage)
  const placeId = place?.kind === 'destination' ? place.id : null
  return draft.placeId === placeId ? draft : null
}

export default function PastMemoryScreen() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const cc = useCommunityMessages()
  const { session, user } = useAuth()
  const memories = useMyMemories()
  const { index, error: placesError } = usePlaces()
  const draft = useMemoryDraft(!id && user ? user.id : null)
  const existing = id ? (memories.data?.find((m) => m.id === id && m.kind === 'past') ?? null) : null
  const formDraft = id ? null : draftForNewEntry(draft, params.get('place'), index, placesError !== null)

  return (
    <AppShell active="moments">
      <div className="h-full overflow-y-auto overscroll-contain bg-[#f7f4ee]">
        <div className="relative mx-auto max-w-md px-5 pb-32 pt-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))]">
          {!session ? (
            <>
              <PageHead to="/moments" label={cc.diary.back} />
              <SignInGate />
            </>
          ) : id && memories.data === undefined ? (
            <>
              <PageHead to={`/moments/${id}`} label={cc.diary.back} />
              <div className="mt-6 h-72 animate-pulse rounded-sm bg-graphite/[0.04] motion-reduce:animate-none" />
            </>
          ) : id && !existing ? (
            <>
              <PageHead to="/moments" label={cc.diary.back} />
              <p className="mt-16 text-center text-[0.86rem] font-light text-graphite-soft">{cc.diary.notFound}</p>
            </>
          ) : formDraft === undefined ? (
            <>
              <PageHead to="/moments" label={cc.diary.back} />
              <div className="mt-6 h-72 animate-pulse rounded-sm bg-graphite/[0.04] motion-reduce:animate-none" />
            </>
          ) : (
            <PastMemoryForm key={existing?.id ?? 'new'} existing={existing} draft={formDraft} />
          )}
        </div>
      </div>
    </AppShell>
  )
}

function PastMemoryForm({ existing, draft }: { existing: MemoryRecord | null; draft: MemoryDraftText | null }) {
  const copy = useMessages()
  const cc = useCommunityMessages()
  const t = cc.addPast
  const f = cc.pastForm
  const { locale } = useLocale()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { index, error: placesError } = usePlaces()
  // From a place's page: "Add a memory of this place" arrives with it chosen.
  const [params] = useSearchParams()
  const fromPage = params.get('place')
  // The first render's draft. Later saves refresh the stored copy and must not reset the form.
  const initialDraft = useRef(existing ? null : draft).current
  const resumed = initialDraft !== null
  const savedAway = useRef(false)

  const [photos, setPhotos] = useState<Picked[]>([])
  const [photosReady, setPhotosReady] = useState(!initialDraft?.photoCount)
  const [photoFixes, setPhotoFixes] = useState<PhotoFix[]>([])
  const [hint, setHint] = useState<Hint | null>(null)
  const [appliedHint, setAppliedHint] = useState<string | null>(null)
  const [fromPhoto, setFromPhoto] = useState<{ place: string | null; date: boolean; unmatched: boolean } | null>(null)
  const [readNothing, setReadNothing] = useState(false)
  const [placeId, setPlaceId] = useState<string | null>(existing?.place_id ?? initialDraft?.placeId ?? null)
  const [prefilled, setPrefilled] = useState(resumed)
  if (!existing && !prefilled && fromPage && index) {
    setPrefilled(true)
    const place = index.bySlug.get(fromPage)
    if (place?.kind === 'destination') setPlaceId(place.id)
  }
  const [label, setLabel] = useState(existing?.place_label ?? initialDraft?.label ?? '')
  const [proposalKind, setProposalKind] = useState<ProposalKind | null>(
    proposalKindOf(existing?.proposal_kind) ?? initialDraft?.proposalKind ?? null,
  )
  const [query, setQuery] = useState('')
  const [precision, setPrecision] = useState<Precision>((existing?.date_precision as Precision | undefined) ?? initialDraft?.precision ?? 'day')
  const [date, setDate] = useState(existing?.remembered_on ?? initialDraft?.date ?? '')
  const [mood, setMood] = useState<Mood | null>(existing?.mood ?? initialDraft?.mood ?? null)
  const [note, setNote] = useState(existing?.note ?? initialDraft?.note ?? '')
  const [placeOpen, setPlaceOpen] = useState(Boolean(existing && !existing.place_id))
  /** The place list is the default. The map replaces it while proposing, including when editing a place that is not on LINKA yet. */
  const [proposing, setProposing] = useState(
    Boolean(existing && !existing.place_id) || (!existing && Boolean(initialDraft?.label?.trim()) && !initialDraft?.placeId),
  )
  /** `undefined` follows a photo on the island; `null` is a mark they cleared. A saved mark starts the edit. */
  const [pin, setPin] = useState<{ lng: number; lat: number } | null | undefined>(
    existing?.proposal_lat != null && existing.proposal_lng != null ? { lng: existing.proposal_lng, lat: existing.proposal_lat } : undefined,
  )
  const [idea, setIdea] = useState(existing?.idea ?? initialDraft?.idea ?? '')
  const [ideaOpen, setIdeaOpen] = useState(true)
  const [examplesOpen, setExamplesOpen] = useState(true)
  const [sendAnon, setSendAnon] = useState(initialDraft?.sendAnon ?? false)
  // A new memory is public unless the person says otherwise; an edit keeps what was saved.
  const [shared, setShared] = useState(existing ? existing.visibility === 'public' : (initialDraft?.shared ?? true))
  /** The place name came from the photo's address: say so, until they edit it. */
  const [labelFromPhoto, setLabelFromPhoto] = useState(false)
  const [state, setState] = useState<'idle' | 'saving' | 'uploading' | 'failed'>('idle')
  const [uploaded, setUploaded] = useState(0)
  const [whereError, setWhereError] = useState(false)
  const [kindError, setKindError] = useState(false)
  const libraryRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const previews = useRef<Picked[]>([])
  useEffect(() => {
    previews.current = photos
  }, [photos])
  useEffect(() => () => previews.current.forEach((p) => URL.revokeObjectURL(p.src)), [])
  useEffect(() => {
    if (!user || !existing || existing.place_id || existing.proposal_lat != null || !existing.place_label) return
    let active = true
    void fetchSuggestionPoint(existing.place_label, user.id).then((found) => {
      if (!active || !found) return
      setPin((current) => (current === undefined ? found : current))
    })
    return () => {
      active = false
    }
  }, [existing, user])
  useEffect(() => {
    const count = initialDraft?.photoCount ?? 0
    if (!count || !user?.id) return
    let active = true
    void loadDraftPhotos(user.id).then(async (files) => {
      if (!active) return
      const picked = files.map((file) => ({ key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`, src: URL.createObjectURL(file), file }))
      setPhotos(picked)
      previews.current = picked
      setPhotosReady(true)
      const fixes: PhotoFix[] = []
      for (const photo of picked) {
        const meta = await readPhotoMetadata(photo.file)
        if (!active) return
        fixes.push({ key: photo.key, takenAt: meta.takenAt, coords: meta.coords })
      }
      if (active) setPhotoFixes(fixes.filter((fix) => previews.current.some((photo) => photo.key === fix.key)))
    })
    return () => {
      active = false
    }
  }, [initialDraft, user?.id])
  usePersistMemoryDraft({
    userId: user?.id,
    active: !existing,
    restored: resumed,
    settled: photosReady && (resumed || !fromPage || index !== undefined),
    pause: savedAway,
    fields: { placeId, label, proposalKind, precision, date, mood, note, idea, sendAnon, shared },
    photos: photos.map((photo) => photo.file),
  })

  // Destinations only (not regions), as the place picker offers them.
  const places = useMemo(() => (index?.all ?? []).filter((p) => p.kind === 'destination'), [index])
  const checkpointRows = useResource('public:checkpoints', fetchCheckpoints)
  // A Touch Point is shown under its place's name. "Main / General" is the
  // default point every destination has, so that name is not repeated.
  const checkpoints = useMemo<Checkpoint[]>(() => {
    return (checkpointRows.data ?? []).map((row) => {
      const place = row.placeId ? index?.byId.get(row.placeId) : undefined
      const ownName = row.name && row.name !== 'Main / General' && row.name !== place?.name
      const name = place ? (ownName ? `${place.name} · ${row.name}` : place.name) : row.name
      return { id: row.id, name, lat: row.lat, lng: row.lng }
    })
  }, [checkpointRows.data, index])
  const placeByCheckpoint = useMemo(() => {
    const byCheckpoint = new Map<string, string>()
    for (const row of checkpointRows.data ?? []) if (row.placeId) byCheckpoint.set(row.id, row.placeId)
    return byCheckpoint
  }, [checkpointRows.data])
  const sequences = useMemo(() => {
    const visible = new Set(photos.map((photo) => photo.key))
    const fixes = photoFixes.flatMap((fix) => (fix.coords && visible.has(fix.key) ? [{ takenAt: fix.takenAt, coords: fix.coords }] : []))
    const raw: SequenceCandidate[] = checkpointSequences(fixes, checkpoints)
    const seen = new Set<string>()
    return raw.filter((sequence: SequenceCandidate) => {
      const key = sequence.names.join('\0')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [photoFixes, photos, checkpoints])
  const anchor = useMemo(() => {
    const visible = new Set(photos.map((photo) => photo.key))
    return proposalAnchor(photoFixes.flatMap((fix) => (visible.has(fix.key) ? [{ coords: fix.coords }] : [])))
  }, [photoFixes, photos])

  const chosen = placeId ? (index?.byId.get(placeId) ?? null) : null
  /**
   * A place's name in the reader's language: English reads its English name;
   * Chinese its Chinese name, or the original kanji when only a romanization
   * exists (kanji read better than romaji); Japanese the name itself.
   */
  const shownName = (place: { name: string; nameLatin: string; romanizedName: string | null }) =>
    locale === 'ja'
      ? place.name
      : locale === 'zh-Hans' && (!place.nameLatin || place.nameLatin === place.romanizedName)
        ? place.name
        : place.nameLatin || place.name
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? places.filter((p) => `${p.name} ${p.nameLatin} ${p.locality ?? ''}`.toLowerCase().includes(q)) : places
    return list.slice(0, 12)
  }, [places, query])

  async function addPhotos(files: File[]) {
    const picked = files.map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, src: URL.createObjectURL(file), file }))
    setPhotos((list) => {
      const next = [...list, ...picked]
      previews.current = next
      return next
    })
    // Every photo is read here, on the device. The first one still here that says anything fills the empty fields.
    const fixes: PhotoFix[] = []
    const metas: (Hint & { key: string })[] = []
    for (const { key, file } of picked) {
      const meta = await readPhotoMetadata(file)
      fixes.push({ key, takenAt: meta.takenAt, coords: meta.coords })
      metas.push({ key, takenOn: meta.takenOn, coords: meta.coords })
    }
    const kept = fixes.filter((fix) => previews.current.some((photo) => photo.key === fix.key))
    setPhotoFixes((list) => [...list, ...kept])
    const keptKeys = new Set(kept.map((fix) => fix.key))
    const firstKept = metas.find((meta) => keptKeys.has(meta.key) && (meta.takenOn || meta.coords))
    if (firstKept) {
      setHint({ takenOn: firstKept.takenOn, coords: firstKept.coords })
      setReadNothing(false)
    } else if (!hint && kept.length > 0) setReadNothing(true)
  }

  // The nearest LINKA place to where the photo was taken, if one is close —
  // worked out from the places as they are now (they may arrive after the photo).
  const hintPlace = useMemo(() => {
    const coords = hint?.coords
    if (!coords) return null
    return places.map((place) => ({ place, metres: straightLineMeters(coords, place) })).sort((a, b) => a.metres - b.metres).find((c) => c.metres <= NEAR_METRES) ?? null
  }, [hint, places])

  // The photo's place replaces whatever is there. The date fills only an empty
  // field. appliedHint stops this photo from writing again after a manual change.
  const hintKey = hint ? `${hint.takenOn ?? ''}|${hint.coords?.lat ?? ''}|${hint.coords?.lng ?? ''}` : null
  const placesReady = index !== null || placesError !== null
  if (hint && hintKey && appliedHint !== hintKey && (!hint.coords || placesReady)) {
    setAppliedHint(hintKey)
    const dateEmpty = !date
    if (hintPlace) {
      setPlaceId(hintPlace.place.id)
      setLabel('')
      setWhereError(false)
    }
    // A failed place list is empty too, but that is not "nothing nearby".
    const unmatched = hint.coords !== null && !hintPlace && !placesError
    if (unmatched) setPlaceOpen(true)
    // Taken on Sado but at no LINKA place: propose it as a new one, marked where the photo was taken.
    if (unmatched && hint.coords && onSketch(hint.coords.lng, hint.coords.lat)) {
      setPlaceId(null)
      setProposing(true)
      setPin(undefined)
    }
    const filledDate = Boolean(dateEmpty && hint.takenOn)
    if (filledDate && hint.takenOn) {
      setPrecision('day')
      setDate(hint.takenOn)
    }
    if (hintPlace || unmatched || filledDate) setFromPhoto({ place: hintPlace ? shownName(hintPlace.place) : null, date: filledDate, unmatched })
    // A date the person already chose stays put and is only offered. Drop the
    // coordinates so accepting that date cannot write the place a second time.
    if (!dateEmpty && hint.takenOn) {
      setAppliedHint(`${hint.takenOn}||`)
      setHint({ takenOn: hint.takenOn, coords: null })
    } else {
      setHint(null)
    }
  }

  function forgetPhotoPlace() {
    setFromPhoto((current) => (current ? { ...current, place: null, unmatched: false } : current))
  }
  function forgetPhotoDate() {
    setFromPhoto((current) => (current?.date ? { ...current, date: false } : current))
  }

  /** One button per place in the order. A single place keeps the whole order as its label. */
  function choicesFor(sequence: SequenceCandidate): { key: string; label: string; placeId: string }[] {
    const stops = sequence.ids.flatMap((id, index) => {
      const nextPlace = placeByCheckpoint.get(id)
      const name = sequence.names[index]
      return nextPlace && name ? [{ key: id, label: name, placeId: nextPlace }] : []
    })
    const distinct = new Set(stops.map((stop) => stop.placeId))
    if (distinct.size <= 1 && stops[0]) return [{ key: sequence.ids.join('/'), label: sequence.names.join(' → '), placeId: stops[0].placeId }]
    return stops
  }

  const offered = sequences.flatMap((sequence) => {
    const choices = choicesFor(sequence)
    return choices.length > 0 ? [{ sequence, choices }] : []
  })
  // Each place once, in the order the photos suggest it, with how far it is
  // from the nearest photo. The same place in several orders is one choice.
  const offeredPlaces = (() => {
    const visible = new Set(photos.map((photo) => photo.key))
    const fixes = photoFixes.flatMap((fix) => (fix.coords && visible.has(fix.key) ? [fix.coords] : []))
    const seen = new Set<string>()
    return offered.flatMap(({ choices }) =>
      choices.flatMap((choice) => {
        if (seen.has(choice.placeId)) return []
        seen.add(choice.placeId)
        const place = index?.byId.get(choice.placeId)
        const metres = place && fixes.length > 0 ? Math.min(...fixes.map((fix) => straightLineMeters(fix, place))) : null
        return [{ placeId: choice.placeId, name: place ? shownName(place) : choice.label, metres }]
      }),
    )
  })()

  const showProposeMap = proposing && !placeId
  const pinPoint = showProposeMap ? (pin === undefined ? anchor : pin) : null

  // A photo's mark on a new place: offer the address there as its name, once,
  // and only while the name is still empty. The person can change it.
  const photoMark = !existing && showProposeMap && pin === undefined ? anchor : null
  const photoMarkKey = photoMark ? `${photoMark.lat},${photoMark.lng}` : null
  const labelNow = useRef(label)
  useEffect(() => {
    labelNow.current = label
  }, [label])
  useEffect(() => {
    if (!photoMarkKey) return
    const [lat, lng] = photoMarkKey.split(',').map(Number)
    const controller = new AbortController()
    void addressOf({ lat, lng }, controller.signal).then((address) => {
      if (!address || controller.signal.aborted || labelNow.current.trim()) return
      setLabel(address)
      setLabelFromPhoto(true)
    })
    return () => controller.abort()
  }, [photoMarkKey])

  function markProposal(event: MouseEvent<HTMLDivElement>) {
    const point = pointOnSketch(event)
    if (point) setPin(point)
  }

  function chooseCheckpointPlace(nextPlaceId: string) {
    setPlaceId(nextPlaceId)
    setLabel('')
    setPin(undefined)
    setWhereError(false)
    setPlaceOpen(false)
    forgetPhotoPlace()
  }

  function acceptHint() {
    if (!hint) return
    if (hintPlace) {
      setPlaceId(hintPlace.place.id)
      setLabel('')
    }
    if (hint.takenOn) {
      setPrecision('day')
      setDate(hint.takenOn)
    }
    setHint(null)
  }

  function storedDate(): string | null {
    if (!date) return null
    if (precision === 'year') return /^\d{4}/.test(date) ? `${date.slice(0, 4)}-01-01` : null
    if (precision === 'month') return /^\d{4}-\d{2}/.test(date) ? `${date.slice(0, 7)}-01` : null
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!placeId && !label.trim()) {
      setWhereError(true)
      setPlaceOpen(true)
      document.getElementById('past-where')?.scrollIntoView({ block: 'center' })
      return
    }
    if (!placeId && !proposalKind) {
      setKindError(true)
      setPlaceOpen(true)
      document.getElementById('past-kind')?.scrollIntoView({ block: 'center' })
      return
    }
    setWhereError(false)
    setKindError(false)
    setState('saving')
    try {
      let memory = await savePastMemory(existing, {
        placeId,
        placeLabel: label,
        rememberedOn: storedDate(),
        precision,
        note,
        mood,
        idea,
        proposalKind: placeId ? null : proposalKind,
        proposalPoint: placeId
          ? null
          : showProposeMap
            ? (pinPoint ? { lng: pinPoint.lng, lat: pinPoint.lat } : null)
            : existing?.proposal_lat != null && existing.proposal_lng != null
              ? { lng: existing.proposal_lng, lat: existing.proposal_lat }
              : null,
        visibility: shared && (placeId || showProposeMap) ? 'public' : 'private',
      })
      // The entry is a memory now. Keep the draft from being rewritten while the
      // photographs upload; it is dropped only once that attempt is finished.
      savedAway.current = true
      if (user) memorySaved(user.id, memory)
      let failed = 0
      const failedPhotos: File[] = []
      if (photos.length > 0 && user) {
        setState('uploading')
        setUploaded(0)
        for (const [i, photo] of photos.entries()) {
          try {
            const row = await addMemoryPhoto(memory, photo.file, memory.memory_photos.length)
            memory = { ...memory, cover_photo_id: memory.cover_photo_id ?? row.id, memory_photos: [...memory.memory_photos, row] }
            memorySaved(user.id, memory)
          } catch {
            failed += 1
            failedPhotos.push(photo.file)
          }
          setUploaded(i + 1)
        }
      }
      if (user && !existing) {
        if (failedPhotos.length === 0) discardMemoryDraft(user.id)
        else {
          // The words are saved. Only the photographs that did not upload stay
          // on this device, so a later visit can still send them.
          try {
            await writeMemoryDraftPhotos(user.id, failedPhotos)
            writeMemoryDraftText(user.id, { placeId, label, proposalKind, precision, date, mood, note, idea, sendAnon, shared }, failedPhotos.length)
          } catch {
            // The memory itself is saved. The next page says the photographs did not all upload.
          }
        }
      }
      // A photo that could not be added can be added again on the page itself, which says so.
      const asked = shared && (placeId || showProposeMap) ? 'public' : 'private'
      const shareSkipped = memory.visibility !== asked
      // A new place on the map is sent as a suggestion, with the mark when there is one.
      // Its reason is their idea for the place, else their own words about it,
      // else a short fallback. Public shows the nickname; only-me stays anonymous.
      // An idea for a place already chosen is sent only when they ask, and only anonymously.
      let suggestionSkipped = false
      const ideaText = idea.trim()
      if (!existing && showProposeMap && label.trim()) {
        try {
          const suggestionId = await submitSuggestion({
            name: label.trim(),
            area: label.trim(),
            // Why go: their idea for the place, else what they wrote about it there.
            reason: ideaText || note.trim().slice(0, 2000) || t.proposeReasonFallback,
            referenceUrl: null,
            point: pinPoint ? { lng: pinPoint.lng, lat: pinPoint.lat } : null,
            attribution: shared ? 'nickname' : 'anonymous',
            locale,
            // A public memory's new place is public in Community at once.
            shareNow: shared,
          })
          // A public memory's photos go with it and are public at once, like the
          // memory (re-encoded, so no location). An only-me memory's never do.
          if (shared && user) {
            for (const [position, photo] of photos.slice(0, SUGGESTION_PHOTOS).entries()) {
              try {
                await addSuggestionPhoto(suggestionId, user.id, photo.file, position, { publish: true })
              } catch {
                // The suggestion stands without this photo; the memory keeps it either way.
              }
            }
          }
          if (user) suggestionsChanged(user.id)
        } catch {
          suggestionSkipped = true
        }
      } else if (!existing && sendAnon && ideaText) {
        const placeName = (chosen?.name ?? label).trim()
        if (placeName) {
          try {
            await submitSuggestion({
              name: placeName,
              area: chosen?.locality?.trim() || placeName,
              reason: ideaText,
              referenceUrl: null,
              point: chosen ? { lng: chosen.lng, lat: chosen.lat } : null,
              attribution: 'anonymous',
              locale,
              shareNow: false,
            })
            if (user) suggestionsChanged(user.id)
          } catch {
            suggestionSkipped = true
          }
        }
      }
      const needsSaying = failed > 0 || shareSkipped || suggestionSkipped
      // A new memory at a LINKA place goes to the map, where its colour spreads
      // and its photo is laid down. Anything to say first keeps the memory's page.
      if (!existing && chosen && !needsSaying) {
        navigate(worldHref(worldPathOf(chosen)), { replace: true, state: { freshPlaceId: chosen.id } satisfies HomeArrivalState })
        return
      }
      navigate(`/moments/${memory.id}`, {
        replace: true,
        state: needsSaying ? { photosFailed: failed || undefined, shareSkipped, suggestionSkipped } : null,
      })
    } catch {
      setState('failed')
    }
  }

  const field = 'block w-full rounded-xl bg-white px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 placeholder:text-graphite-faint focus:ring-graphite/30'
  const kindField = (
    <label id="past-kind" className="mt-4 block text-[0.72rem] text-graphite-soft">
      {t.proposeKindLabel}
      <select
        value={proposalKind ?? ''}
        onChange={(event) => {
          setProposalKind(proposalKindOf(event.target.value))
          setKindError(false)
        }}
        aria-invalid={kindError}
        className={cn(field, 'mt-2', kindError && 'ring-[#a0442c]/60')}
      >
        <option value="">{t.proposeKindPlaceholder}</option>
        {PROPOSAL_KINDS.map((kind) => (
          <option key={kind} value={kind}>{t.proposeKinds[kind]}</option>
        ))}
      </select>
      {kindError && <p role="alert" className="mt-2 text-[0.72rem] text-[#a0442c]">{t.proposeKindNeeded}</p>}
    </label>
  )
  const busy = state === 'saving' || state === 'uploading'
  const placeName = chosen?.name || label.trim()
  const shown = shownDate(date, precision, locale)

  function pickFiles(input: HTMLInputElement | null) {
    const files = Array.from(input?.files ?? []).slice(0, 10 - photos.length)
    if (input) input.value = ''
    if (files.length) void addPhotos(files)
  }

  function removePhoto(key: string) {
    const photo = photos.find((item) => item.key === key)
    if (photo) URL.revokeObjectURL(photo.src)
    setPhotos((list) => {
      const next = list.filter((item) => item.key !== key)
      previews.current = next
      return next
    })
    setPhotoFixes((list) => list.filter((item) => item.key !== key))
  }

  function openDate() {
    const input = dateRef.current
    if (!input) return
    try {
      input.showPicker()
    } catch {
      input.focus()
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} noValidate>
      <PageHead to={existing ? `/moments/${existing.id}` : '/moments'} label={cc.diary.back} title={existing ? f.editTitle : t.title} />
      {resumed && <p className="mt-3 text-center text-[0.72rem] font-light leading-relaxed text-graphite-soft">{copy.draft.resumed}</p>}

      {!existing && (
        <section className="mt-7">
          {photos.length === 0 ? (
            <label className="flex min-h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-[1.35rem] border border-dashed border-graphite/25 bg-white/55 text-graphite">
              <span aria-hidden className="text-[1.85rem] font-light leading-none">+</span>
              <span className="text-[0.95rem]">{copy.memory.addPhoto}</span>
              <input ref={libraryRef} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" onChange={() => pickFiles(libraryRef.current)} />
            </label>
          ) : (
            <div className="rounded-[1.35rem] border border-dashed border-graphite/25 bg-white/55 p-3">
              <ul className="grid grid-cols-3 gap-2">
                {photos.map((photo) => (
                  <li key={photo.key} className="relative">
                    <img src={photo.src} alt="" className="aspect-square w-full rounded-xl object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.key)}
                      aria-label={copy.memory.removePhoto}
                      className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-graphite/80 text-[0.75rem] text-paper-lit"
                    >
                      ×
                    </button>
                  </li>
                ))}
                {photos.length < 10 && (
                  <li>
                    <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-graphite/25 text-graphite">
                      <span aria-hidden className="text-[1.4rem] leading-none">+</span>
                      <input ref={libraryRef} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" onChange={() => pickFiles(libraryRef.current)} />
                    </label>
                  </li>
                )}
              </ul>
            </div>
          )}
          <div className="mt-3 flex items-start justify-between gap-4">
            <p className="text-[0.72rem] leading-relaxed text-graphite-soft">{t.photoNote}</p>
            <button type="button" onClick={() => cameraRef.current?.click()} className="shrink-0 text-[0.78rem] text-graphite underline underline-offset-[5px]">
              {t.camera}
            </button>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={() => pickFiles(cameraRef.current)} />
          </div>
          {hint && (hint.takenOn || hintPlace) && (
            <div role="status" className="mt-4 rounded-xl bg-[#fbf3de] px-4 py-3.5 ring-1 ring-[#e8d49a]">
              <p className="text-[0.64rem] tracking-[0.06em] text-graphite-soft">{t.basedOnPhoto}</p>
              {hint.takenOn && <p className="mt-1.5 text-[0.84rem] text-graphite">{t.suggestedDate(formatCalendarDate(hint.takenOn, locale))}</p>}
              {hintPlace && (
                <p lang="ja" className="mt-0.5 text-[0.84rem] text-graphite">
                  {t.suggestedPlace(shownName(hintPlace.place), formatDistance(hintPlace.metres, locale))}
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={acceptHint} className="min-h-10 rounded-full bg-graphite px-4 text-[0.74rem] text-paper-lit">{t.useSuggestion}</button>
                <button type="button" onClick={() => setHint(null)} aria-label={f.cancel} className="min-h-10 rounded-full px-4 text-[0.74rem] text-graphite ring-1 ring-graphite/20">✕</button>
              </div>
            </div>
          )}
          {fromPhoto?.place && (
            <p role="status" lang="ja" className="mt-3 text-[0.72rem] leading-relaxed text-graphite-soft">{t.filledPlace(fromPhoto.place)}</p>
          )}
          {fromPhoto?.date && <p role="status" className="mt-1 text-[0.72rem] leading-relaxed text-graphite-soft">{t.filledDate}</p>}
          {fromPhoto?.unmatched && <p role="status" className="mt-3 text-[0.72rem] leading-relaxed text-graphite-soft">{t.noNearbyPlace}</p>}
          {readNothing && !hint && !fromPhoto && <p className="mt-3 text-[0.68rem] text-graphite-faint">{t.noMetadata}</p>}
          {offeredPlaces.length > 0 && (
            <div className="mt-4 rounded-xl bg-white px-4 py-3.5 ring-1 ring-graphite/10">
              <p className="text-[0.64rem] tracking-[0.06em] text-graphite-soft">{t.checkpointOrders}</p>
              <ul lang="ja" className="mt-2 flex flex-wrap gap-2 text-[0.84rem] leading-relaxed text-graphite">
                {offeredPlaces.map((choice) => {
                  const selected = placeId === choice.placeId
                  return (
                    <li key={choice.placeId}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => chooseCheckpointPlace(choice.placeId)}
                        className={cn('min-h-10 rounded-full px-3.5 text-left', selected ? 'bg-graphite text-paper-lit' : 'bg-white text-graphite ring-1 ring-graphite/15')}
                      >
                        {choice.name}
                        {choice.metres !== null && <span className={cn('ml-1.5 text-[0.7rem]', selected ? 'text-paper-lit/70' : 'text-graphite-soft')}>{formatDistance(choice.metres, locale)}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      <section id="past-where" className="mt-6 border-b border-graphite/10">
        <button
          type="button"
          aria-expanded={placeOpen}
          onClick={() => setPlaceOpen((open) => !open)}
          className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
        >
          <PinIcon />
          <span className={cn('min-w-0 flex-1 truncate text-[0.95rem]', placeName ? 'text-graphite' : 'text-graphite-faint')}>
            {placeName || t.addPlaceLater}
          </span>
          <ChevronIcon className={cn('transition-transform', placeOpen && 'rotate-90')} />
        </button>
        {placeOpen && (
          <div className="pb-4">
            {chosen ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-graphite/10">
                <div className="min-w-0">
                  <p lang="ja" className="truncate text-[0.95rem] text-graphite">{chosen.name}</p>
                  <p className="text-[0.62rem] uppercase tracking-[0.16em] text-graphite-soft">{chosen.nameLatin}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlaceId(null)
                    setProposing(false)
                    setPin(undefined)
                    forgetPhotoPlace()
                  }}
                  className="min-h-10 shrink-0 rounded-full px-3.5 text-[0.72rem] text-graphite ring-1 ring-graphite/20"
                >
                  {f.change}
                </button>
              </div>
            ) : showProposeMap ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setProposing(false)
                    if (!existing) {
                      setLabel('')
                      setProposalKind(null)
                    }
                    setKindError(false)
                    setPin(undefined)
                  }}
                  className="min-h-10 text-[0.78rem] text-graphite underline underline-offset-4"
                >
                  {t.proposeBack}
                </button>
                <div className="mt-3">
                  <p className="text-[0.72rem] text-graphite-soft">{t.proposeMap}</p>
                  <p className="mt-1 text-[0.66rem] leading-relaxed text-graphite-faint">{t.proposeMapHint}</p>
                  <div
                    role="button"
                    tabIndex={-1}
                    aria-label={t.proposeMap}
                    className="mt-2 cursor-crosshair rounded-xl bg-white/70 p-2 ring-1 ring-graphite/10"
                    onClick={markProposal}
                  >
                    <SadoSketch
                      className="mx-auto w-full"
                      label={t.proposeMap}
                      pins={pinPoint ? [{ id: 'new', kind: 'suggested', lng: pinPoint.lng, lat: pinPoint.lat, label: label.trim() || undefined }] : []}
                    />
                  </div>
                  {pinPoint && (
                    <button type="button" onClick={() => setPin(null)} className="mt-1 min-h-9 text-[0.68rem] text-graphite-soft underline underline-offset-4">
                      {cc.suggest.pinClear}
                    </button>
                  )}
                </div>
                <label className="mt-4 block text-[0.72rem] text-graphite-soft">
                  {t.ownWords}
                  <input
                    value={label}
                    onChange={(e) => {
                      setLabel(e.target.value)
                      setLabelFromPhoto(false)
                      setWhereError(false)
                      forgetPhotoPlace()
                    }}
                    maxLength={120}
                    placeholder={t.ownWordsPlaceholder}
                    aria-invalid={whereError}
                    className={cn(field, 'mt-2', whereError && 'ring-[#a0442c]/60')}
                  />
                </label>
                {labelFromPhoto && label && <p role="status" className="mt-1.5 text-[0.66rem] leading-relaxed text-graphite-soft">{t.addressFromPhoto}</p>}
                {kindField}
              </>
            ) : (
              <>
                <label className="block text-[0.72rem] text-graphite-soft">
                  {f.searchPlaces}
                  <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" className={cn(field, 'mt-2')} />
                </label>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPlaceId(p.id)
                          setProposing(false)
                          setLabel('')
                          setPin(undefined)
                          setWhereError(false)
                          setPlaceOpen(false)
                          forgetPhotoPlace()
                        }}
                        lang={shownName(p) === p.name ? 'ja' : undefined}
                        className="min-h-10 rounded-full bg-white px-3.5 text-[0.78rem] text-graphite ring-1 ring-graphite/12"
                      >
                        {shownName(p)}
                      </button>
                    </li>
                  ))}
                </ul>
                {query.trim() && matches.length === 0 && <p className="mt-2 text-[0.66rem] text-graphite-faint">{f.noMatch}</p>}
                {existing ? (
                  <>
                    <label className="mt-4 block text-[0.72rem] text-graphite-soft">
                      {t.ownWords}
                      <input
                        value={label}
                        onChange={(e) => {
                          setLabel(e.target.value)
                          setWhereError(false)
                          forgetPhotoPlace()
                        }}
                        maxLength={120}
                        placeholder={t.ownWordsPlaceholder}
                        aria-invalid={whereError}
                        className={cn(field, 'mt-2', whereError && 'ring-[#a0442c]/60')}
                      />
                    </label>
                    {(label.trim() || proposalKind) && kindField}
                    <button
                      type="button"
                      onClick={() => {
                        setProposing(true)
                        setPlaceId(null)
                        setWhereError(false)
                      }}
                      className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-[0.86rem] text-graphite shadow-[0_1px_2px_rgba(51,48,43,0.06)] ring-1 ring-graphite/15"
                    >
                      <PinIcon className="size-4 text-graphite-soft" />
                      {t.proposeOpen}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setProposing(true)
                      setPlaceId(null)
                      setWhereError(false)
                    }}
                    className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-4 text-[0.86rem] text-graphite shadow-[0_1px_2px_rgba(51,48,43,0.06)] ring-1 ring-graphite/15"
                  >
                    <PinIcon className="size-4 text-graphite-soft" />
                    {t.proposeOpen}
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {whereError && <p role="alert" className="pb-3 text-[0.72rem] text-[#a0442c]">{f.needWhere}</p>}
      </section>

      <section className="flex items-center gap-3 border-b border-graphite/10 py-3">
        <CalendarIcon />
        {precision === 'year' ? (
          <input
            aria-label={t.dateLabel}
            type="number"
            inputMode="numeric"
            value={date.slice(0, 4)}
            onChange={(e) => {
              setDate(e.target.value)
              forgetPhotoDate()
            }}
            min={1900}
            max={String(d.getFullYear())}
            placeholder={t.dateEmpty}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-[0.95rem] text-graphite outline-none placeholder:text-graphite-faint"
          />
        ) : (
          <button type="button" onClick={openDate} className={cn('min-h-11 min-w-0 flex-1 truncate text-left text-[0.95rem]', shown ? 'text-graphite' : 'text-graphite-faint')}>
            {shown || t.dateEmpty}
          </button>
        )}
        {date && (
          <button
            type="button"
            onClick={() => {
              setDate('')
              forgetPhotoDate()
            }}
            className="text-[0.68rem] text-graphite-soft underline underline-offset-4"
          >
            {f.clearDate}
          </button>
        )}
        <CalendarIcon className="size-[1.05rem] text-graphite-soft" />
        <div className="flex shrink-0 rounded-full bg-[#ece8e1] p-0.5">
          {(['day', 'month', 'year'] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={precision === p}
              onClick={() => setPrecision(p)}
              className={cn('min-h-8 min-w-8 rounded-full px-2 text-[0.78rem]', precision === p ? 'bg-graphite text-paper-lit' : 'text-graphite-soft')}
            >
              {t.precision[p]}
            </button>
          ))}
        </div>
        {precision !== 'year' && (
          <input
            ref={dateRef}
            aria-hidden
            type={precision === 'day' ? 'date' : 'month'}
            value={precision === 'day' ? date : date.slice(0, 7)}
            onChange={(e) => {
              setDate(e.target.value)
              forgetPhotoDate()
            }}
            max={precision === 'day' ? TODAY : undefined}
            tabIndex={-1}
            className="sr-only"
          />
        )}
      </section>

      <label className="mt-5 block">
        <span className="sr-only">{t.textLabel}</span>
        <textarea
          id="past-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={4000}
          rows={5}
          placeholder={t.notePrompt}
          className="block w-full resize-none rounded-2xl border border-graphite/10 bg-white/80 px-4 py-3.5 text-[16px] font-light leading-relaxed text-graphite outline-none placeholder:text-graphite-faint focus:border-graphite/25"
        />
      </label>

      <div role="radiogroup" aria-label={t.moodLabel} className="mt-4 flex items-center justify-between px-1">
        {MOODS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={mood === option}
            aria-label={copy.memory.moods[option]}
            onClick={() => setMood(mood === option ? null : option)}
            className={cn('flex size-11 items-center justify-center rounded-full text-[1.45rem] leading-none', mood === option && 'bg-[#f0c36a]')}
          >
            <span aria-hidden>{MOOD_EMOJI[option]}</span>
          </button>
        ))}
      </div>

      <section className="mt-5 rounded-2xl bg-[#e7eef1] px-4 py-3.5">
        <button
          type="button"
          aria-expanded={ideaOpen}
          onClick={() => setIdeaOpen((open) => !open)}
          className="flex w-full items-center gap-2 text-left"
        >
          <IdeaIcon />
          <span className="flex-1 text-[0.95rem] font-light text-graphite">{t.ideaTitle}</span>
          <ChevronDown className={cn('transition-transform', ideaOpen && 'rotate-180')} />
        </button>
        {ideaOpen && (
          <div className="mt-2.5">
            <p className="text-[0.8rem] font-light leading-relaxed text-graphite-soft">{t.ideaPrompt}</p>
            <textarea
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              maxLength={IDEA_MAX}
              rows={3}
              placeholder={t.ideaPlaceholder}
              aria-label={t.ideaTitle}
              className="mt-3 block w-full resize-none rounded-xl border border-white/80 bg-white/80 px-3.5 py-3 text-[0.92rem] font-light leading-relaxed text-graphite outline-none placeholder:text-graphite-faint focus:border-graphite/20"
            />
            <button
              type="button"
              aria-expanded={examplesOpen}
              onClick={() => setExamplesOpen((open) => !open)}
              className="mt-3 flex items-center gap-1.5 text-[0.78rem] text-graphite-soft"
            >
              <ChevronDown className={cn('size-3.5 transition-transform', !examplesOpen && '-rotate-90')} />
              {t.ideaExamplesLabel}
            </button>
            {examplesOpen && (
              <ul className="mt-1.5 space-y-1">
                {t.ideaExamples.map((example) => (
                  <li key={example}>
                    <button
                      type="button"
                      onClick={() => setIdea(example)}
                      className="text-left text-[0.8rem] font-light leading-relaxed text-graphite-soft hover:text-graphite"
                    >
                      ・{example}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[0.68rem] font-light leading-relaxed text-graphite-soft">{t.ideaPrivate}</p>
          </div>
        )}
      </section>

      <div className="mt-4">
        <label className={cn('relative inline-flex', showProposeMap && 'flex w-full')}>
          {shared ? (
            <OpenIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          ) : (
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          )}
          {/* Public is the default and comes first; "only me" is one tap away. */}
          <select
            value={shared ? 'public' : 'private'}
            onChange={(event) => setShared(event.target.value !== 'private')}
            aria-label={showProposeMap ? t.proposeReviewNote : t.onlyMe}
            className={cn(
              'appearance-none rounded-full bg-white py-2.5 pl-9 pr-8 text-[0.86rem] text-graphite shadow-[0_1px_2px_rgba(51,48,43,0.06)] ring-1 ring-graphite/10 outline-none',
              showProposeMap && 'w-full',
            )}
          >
            {showProposeMap ? (
              <>
                <option value="public">{t.proposePublic}</option>
                <option value="private">{t.proposeOnlyMe}</option>
              </>
            ) : (
              <>
                <option value="public">{t.onPlace}</option>
                <option value="private">{t.onlyMe}</option>
              </>
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
        </label>
        {showProposeMap && <p className="mt-2 text-[0.68rem] leading-relaxed text-graphite-soft">{t.proposeReviewNote}</p>}
        {!showProposeMap && shared && <p className="mt-2 text-[0.68rem] leading-relaxed text-graphite-soft">{t.publicShowsAll}</p>}
      </div>

      {!existing && !showProposeMap && (
        <label className="mt-4 flex items-center gap-2.5 text-[0.84rem] text-graphite">
          <input
            type="checkbox"
            checked={sendAnon}
            disabled={idea.trim().length === 0}
            onChange={(event) => setSendAnon(event.target.checked)}
            className="size-4 shrink-0 rounded-sm accent-graphite disabled:opacity-40"
          />
          <span>{t.sendAnonymously}</span>
        </label>
      )}

      {state === 'failed' && <p role="alert" className="mt-4 text-center text-[0.74rem] text-[#a0442c]">{f.failed}</p>}
      <button type="submit" disabled={busy} className="mt-8 min-h-14 w-full rounded-full bg-[#2a2724] text-[1.02rem] tracking-[0.08em] text-white disabled:opacity-50">
        {state === 'uploading' ? f.uploading(uploaded, photos.length) : state === 'saving' ? f.saving : t.saveNow}
      </button>
      {state === 'uploading' && (
        <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-graphite/10">
          <div className="h-full bg-graphite/60 transition-[width] duration-500" style={{ width: `${(uploaded / Math.max(1, photos.length)) * 100}%` }} />
        </div>
      )}
    </form>
  )
}

function shownDate(date: string, precision: Precision, locale: Locale): string {
  if (!date) return ''
  if (precision === 'year') return date.slice(0, 4)
  if (precision === 'month') {
    const [year, month] = [date.slice(0, 4), date.slice(5, 7)]
    return year && month ? `${year}/${month}` : date
  }
  if (locale === 'en') return formatCalendarDate(date, locale)
  const [year, month, day] = date.slice(0, 10).split('-')
  return year && month && day ? `${year}/${month}/${day}` : date
}

function PageHead({ to, label, title }: { to: string; label: string; title?: string }) {
  return (
    <header className="relative pt-2">
      <div className="relative flex min-h-11 items-center justify-end">
        <BackLink to={to} label={label} />
        <LanguageSwitcher />
      </div>
      {title && <h1 className="mt-5 text-center text-[1.05rem] tracking-[0.12em] text-graphite">{title}</h1>}
    </header>
  )
}

function BackLink({ to, label }: { to: string; label: string }) {
  // Back to where the form was opened from (the map's +, a memory); `to` only when there is nowhere.
  const goBack = useGoBack(to)
  return (
    <Link to={to} onClick={goBack} aria-label={label} className="absolute left-0 top-0 flex size-11 items-center justify-center rounded-full text-graphite outline-none focus-visible:ring-2 focus-visible:ring-graphite/30">
      <svg aria-hidden viewBox="0 0 24 24" className="size-5">
        <path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  )
}

function IdeaIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0 text-graphite-soft">
      <circle cx="12" cy="12" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12 16.2v.4M9.6 10.2a2.4 2.4 0 1 1 3.7 2c-.7.5-1.3 1-1.3 1.9v.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function PinIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-5 shrink-0 text-graphite', className)}>
      <path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="11" r="1.7" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-5 shrink-0 text-graphite', className)}>
      <rect x="4" y="5.5" width="16" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-4 shrink-0 text-graphite-faint', className)}>
      <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Shared: an open circle, the opposite of the lock. */
function OpenIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={cn('size-4 text-[#5f7a55]', className)}>
      <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.6 8h10.8M8 2.4c1.7 1.6 2.5 3.5 2.5 5.6S9.7 12 8 13.6M8 2.4C6.3 4 5.5 5.9 5.5 8s.8 4 2.5 5.6" fill="none" stroke="currentColor" strokeWidth="0.9" />
    </svg>
  )
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-4 text-[#e0a15a]', className)}>
      <rect x="6" y="11" width="12" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ChevronDown({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn('size-4 text-graphite-soft', className)}>
      <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
