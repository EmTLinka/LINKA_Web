import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { GRAIN, SketchCover, Stamp, Tape } from '@/components/notebook/Notebook'
import LoadFailed from '@/components/ui/LoadFailed'
import { memorySaved, useMyPlaces, type JourneyEntry } from '@/data/journey'
import { useAuth } from '@/features/auth/useAuth'
import { MOOD_TINT } from '@/features/journal/mood'
import MemoryPhotos from '@/features/journal/components/MemoryPhotos'
import { faceOf } from '@/features/journal/entry'
import DeleteMemory from '@/features/journey/DeleteMemory'
import ShareState from '@/features/journey/ShareState'
import SignInGate from '@/features/journey/SignInGate'
import { useJourney } from '@/features/journey/useJourney'
import { saveMemory, setSharing, type MemoryRecord } from '@/features/memories/api'
import { entryPlaceOf, mapHrefOf } from '@/features/memories/entryPlace'
import { fetchIdea, type MemoryIdea } from '@/features/memories/extras'
import MemoryComposer from '@/features/memories/MemoryComposer'
import PhotoViewer from '@/features/memories/PhotoViewer'
import { PrivatePhoto } from '@/features/memories/PrivatePhoto'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import AppShell from '@/layouts/AppShell'
import { MOOD_EMOJI } from '@/lib/i18n/journeyMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { HTML_LANG } from '@/lib/i18n/locale'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * /moments/:id — one page of the journal, opened. `:id` is a verified
 * visit's id (as before) or a journal entry's own id.
 *
 *   verified  the visit's memory: mood and words edited in place, photos
 *   past      the journal entry: its words and photos; edited on its own
 *             form, and it can be deleted (a visit's memory cannot — the
 *             visit stays, whatever is written about it)
 *
 * Private: a guest sees the sign-in gate, and an id that is not the
 * signed-in person's own is simply not there (RLS never returns anyone
 * else's).
 */
export default function MomentScreen() {
  const { id = '' } = useParams()
  const copy = useMessages()
  const { session } = useAuth()
  const journey = useJourney()
  const entry = journey.moments.find((m) => m.id === id) ?? null

  return (
    <AppShell active="moments">
      <div className="h-full overflow-y-auto overscroll-contain bg-paper-lit">
        <div aria-hidden className="pointer-events-none fixed inset-0" style={{ backgroundImage: GRAIN }} />
        <div className="relative mx-auto max-w-md pb-36 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="px-3">
            <Link to="/moments" className="-ml-1 flex min-h-11 w-fit items-center gap-2 rounded-lg px-2 text-[0.64rem] uppercase tracking-[0.22em] text-graphite-soft">
              ‹ {copy.moments.all}
            </Link>
          </div>

          {!session && (
            <div className="px-5">
              <SignInGate />
            </div>
          )}
          {session && journey.error !== null && !journey.ready && (
            <div className="px-5">
              <LoadFailed onRetry={journey.reload} />
            </div>
          )}
          {session && !journey.ready && journey.error === null && <div className="mx-5 mt-6 h-72 animate-pulse rounded-sm bg-graphite/[0.04] motion-reduce:animate-none" />}
          {session && journey.ready && !entry && <p className="mt-16 px-5 text-center text-[0.86rem] font-light text-graphite-soft">{copy.moments.notFound}</p>}
          {entry && <MomentPage key={entry.id} entry={entry} />}
        </div>
      </div>
    </AppShell>
  )
}

function MomentPage({ entry }: { entry: JourneyEntry }) {
  const copy = useMessages()
  const cc = useCommunityMessages()
  const mc = useMemoryMessages().editor
  const { locale } = useLocale()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { photosFailed?: number; shareSkipped?: boolean } | null }
  const face = faceOf(entry, locale)
  const memory = entry.memory
  const cover = face.photos[0]
  const urls = usePhotoUrls(cover ? [cover] : [])
  const [viewing, setViewing] = useState(false)
  const mt = useMemoryMessages().moments
  const myPlaces = useMyPlaces()
  const map = mapHrefOf(entryPlaceOf(entry, myPlaces.data ?? []))
  const [idea, setIdea] = useState<MemoryIdea | null>(null)
  const memoryId = memory?.id ?? null
  useEffect(() => {
    if (!memoryId) return
    let active = true
    fetchIdea(memoryId).then((next) => active && setIdea(next), () => {})
    return () => {
      active = false
    }
  }, [memoryId])

  return (
    <article>
      <div className="relative mx-5 mt-3">
        <figure className="bg-white p-[5px] pb-2 shadow-[0_1px_2px_rgba(51,48,43,0.12),0_14px_30px_-16px_rgba(51,48,43,0.45)]" style={{ transform: 'rotate(-0.8deg)' }}>
          {cover ? (
            <button type="button" onClick={() => setViewing(true)} aria-label={copy.memory.photoAlt(face.name)} className="block w-full outline-none">
              <PrivatePhoto photo={cover} urls={urls} size="full" loading="eager" className="block aspect-[4/3] w-full bg-paper-shade object-cover" />
            </button>
          ) : (
            <div className="aspect-[4/2.4] w-full">
              <SketchCover title={face.name} seed={3} />
            </div>
          )}
        </figure>
        {face.verified ? (
          <Stamp top="LINKA TOUCH" bottom={face.stamp ?? ''} size={78} className="absolute -right-2 -top-5" angle={-12} />
        ) : (
          <Tape tone="sun" className="-top-2 left-8" style={{ transform: 'rotate(-5deg)' }} />
        )}
      </div>

      <header className="mt-7 px-5">
        <p className="text-[0.6rem] uppercase tracking-[0.2em] text-graphite-soft">
          {face.verified ? (
            <>
              <span aria-hidden className="touchpoint-mark mr-1.5 normal-case tracking-normal text-graphite">:)))</span>
              {cc.diary.verifiedBadge} · <span className="tabular-nums">{face.date}</span>
            </>
          ) : (
            <span className="normal-case tracking-[0.08em]">
              {cc.diary.pastBadge} · <span className="italic text-graphite">{face.date ?? cc.diary.noDate}</span>
            </span>
          )}
        </p>
        <h1 lang="ja" className="mt-2 text-[1.8rem] font-extralight leading-snug tracking-[0.1em] text-graphite">{face.name}</h1>
        {face.second && <p className="text-[0.58rem] uppercase tracking-[0.24em] text-graphite-soft">{face.second}</p>}
        <p className="mt-3 max-w-sm text-[0.7rem] font-light leading-relaxed text-graphite-soft">{face.verified ? cc.diary.verifiedExplain : cc.diary.pastExplain}</p>
        {face.slug && (
          <Link to={`/place/${face.slug}`} className="mt-3 inline-flex min-h-10 items-center text-[0.72rem] text-graphite underline decoration-graphite/25 underline-offset-4">
            {cc.diary.openPlace} ›
          </Link>
        )}
      </header>

      {!face.verified && (memory?.mood || memory?.note) && (
        <section className="mt-6 px-5">
          {memory?.mood && (
            <p className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.78rem] text-graphite" style={{ backgroundColor: `${MOOD_TINT[memory.mood]}b3` }}>
              <span aria-hidden>{MOOD_EMOJI[memory.mood]}</span>
              {copy.memory.moods[memory.mood]}
            </p>
          )}
          {memory?.note && (
            <p lang={HTML_LANG[locale]} className="mt-4 whitespace-pre-wrap bg-[repeating-linear-gradient(transparent_0_1.75rem,rgba(111,104,96,0.13)_1.75rem_calc(1.75rem+1px))] text-[0.94rem] font-light leading-[1.75rem] text-graphite">
              {memory.note}
            </p>
          )}
        </section>
      )}

      {entry.kind === 'visit' && (
        <section className="mt-7 px-5">
          <MemoryComposer visit={{ visitId: entry.visit.id, placeId: entry.visit.place_id }} placeName={face.name} withPhotos={false} />
        </section>
      )}

      <div className="mt-9 px-5">
        {state?.photosFailed ? <p role="alert" className="mb-3 text-[0.7rem] text-[#a0442c]">{cc.pastForm.photoFailed}</p> : null}
        {state?.shareSkipped ? <p role="status" className="mb-3 text-[0.7rem] text-graphite-soft">{copy.memory.shareNotSaved}</p> : null}
        <MemoryPhotos
          memory={memory}
          placeName={face.name}
          onChange={() => {}}
          ensureMemory={async () => {
            if (memory) return memory
            if (entry.kind !== 'visit') throw new Error('A journal entry always has its memory.')
            const saved = await saveMemory(null, { visitId: entry.visit.id, placeId: entry.visit.place_id }, { note: '', mood: null })
            if (user) memorySaved(user.id, saved.memory)
            return saved.memory
          }}
        />
      </div>

      {idea && memory && (
        <section className="mx-5 mt-8 rounded-2xl bg-mist/60 px-4 py-3.5">
          <h2 className="text-[0.82rem] text-graphite">{mc.ideaTitle}</h2>
          <p className="mt-1.5 whitespace-pre-wrap text-[0.84rem] font-light leading-relaxed text-graphite">{idea.body}</p>
          <p className="mt-2 text-[0.66rem] leading-snug text-graphite-soft">{idea.share_consent ? mc.ideaConsentExplain : mc.ideaPrivate}</p>
        </section>
      )}

      {entry.kind === 'past' && memory?.place_id && <ShareOnPlace memory={memory} />}

      <div className="mt-8 flex flex-wrap items-center gap-3 px-5">
        <ShareState memory={memory} />
        {map && (
          <Link to={map} className="flex min-h-11 items-center text-[0.76rem] text-graphite underline decoration-graphite/25 underline-offset-4">
            {mt.viewMap}
          </Link>
        )}
      </div>

      <div className="mt-4 flex flex-col items-center gap-2 px-5">
        {entry.kind === 'past' && (
          <Link to={`/moments/${entry.id}/edit`} className="flex min-h-12 w-full items-center justify-center rounded-full text-[0.84rem] text-graphite ring-1 ring-graphite/20">
            {cc.diary.edit}
          </Link>
        )}
        {memory && <DeleteMemory memory={memory} onDeleted={() => entry.kind === 'past' && navigate('/moments', { replace: true })} />}
      </div>

      {viewing && cover && urls[cover.storage_path] && (
        <PhotoViewer src={urls[cover.storage_path]} alt={copy.memory.photoAlt(face.name)} width={cover.width} height={cover.height} onClose={() => setViewing(false)} />
      )}
    </article>
  )
}

/**
 * A journal entry at a LINKA place can be offered to that place — photographs
 * and words — and taken back. Offering it submits it for review.
 */
function ShareOnPlace({ memory }: { memory: MemoryRecord }) {
  const t = useMemoryMessages().editor
  const copy = useMessages()
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  // The tick moves at once; if the server refuses, it goes back and says so.
  const [asked, setAsked] = useState<boolean | null>(null)
  const shared = asked ?? memory.visibility === 'public'
  // Shared before words could be offered: still photographs only, and said so.
  const photosOnly = memory.visibility === 'public' && memory.share_note === false

  async function toggle(next: boolean) {
    setBusy(true)
    setFailed(false)
    setAsked(next)
    try {
      const saved = await setSharing(memory.id, next)
      if (user) memorySaved(user.id, saved)
    } catch {
      setFailed(true)
    } finally {
      setAsked(null)
      setBusy(false)
    }
  }

  return (
    <div className="mt-8 px-5">
      <label className="flex min-h-11 items-center gap-2.5 text-[0.8rem] leading-snug text-graphite">
        <input type="checkbox" checked={shared} disabled={busy} onChange={(event) => void toggle(event.target.checked)} className="size-4 shrink-0 accent-graphite" />
        <span>{photosOnly ? copy.memory.share : t.shareAll}</span>
      </label>
      <p className="text-[0.66rem] leading-relaxed text-graphite-soft">{failed ? t.failedShare : photosOnly ? copy.memory.shared : t.shareExplain}</p>
    </div>
  )
}
