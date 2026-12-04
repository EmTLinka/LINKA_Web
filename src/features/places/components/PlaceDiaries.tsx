import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useResource } from '@/data/store'
import { fetchPlaceMemories, fetchSharedPhotos, type PlaceMemory, type SharedPhoto } from '@/features/memories/api'
import { thumbPathOf } from '@/features/memories/photos'
import PhotoViewer from '@/features/memories/PhotoViewer'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import Translatable from '@/features/translate/Translatable'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { formatCalendarDate } from '@/lib/i18n/locale'
import { useMessages } from '@/lib/i18n/useMessages'
import { PastMemoryScreen } from '@/routes/lazyScreens'

type Viewing = { src: string; width: number; height: number }

/**
 * みんなの思い出 — public memories at this place, on the card the map opens.
 *
 *   Saved public since 20261204130000: the author's name, their words, their
 *   idea for the place and their photos.
 *   Saved public before that: their photos only, as their authors agreed.
 *
 * Memories live here, by their place; suggestions live in Community.
 */
export default function PlaceDiaries({ placeId, slug }: { placeId: string; slug?: string | null }) {
  const copy = useMessages()
  const { locale } = useLocale()
  const memories = useResource(`public:place-memories:${placeId}`, () => fetchPlaceMemories(placeId).catch(() => []), 60_000)
  const shared = useResource(`public:shared-photos:${placeId}`, () => fetchSharedPhotos(placeId), 60_000)
  const withWords = memories.data ?? []
  const shown = new Set(withWords.map((memory) => memory.id))
  const photosOnly = (shared.data ?? []).filter((photo) => !shown.has(photo.memory_id)).reverse()
  const urls = usePhotoUrls([...withWords.flatMap((memory) => memory.photos), ...photosOnly])
  const [viewing, setViewing] = useState<Viewing | null>(null)

  if (memories.data === undefined || shared.data === undefined) return null
  const empty = withWords.length === 0 && photosOnly.length === 0

  return (
    <section className="mt-7">
      <h3 className="text-[0.62rem] uppercase tracking-[0.2em] text-graphite-soft">{copy.sheet.diaries}</h3>
      {empty && <p className="mt-2 text-[0.72rem] text-graphite-faint">{copy.sheet.diariesNone}</p>}
      {withWords.length > 0 && (
        <ul className="mt-3 space-y-3">
          {withWords.map((memory) => (
            <Memory key={memory.id} memory={memory} urls={urls} onView={setViewing} date={formatCalendarDate((memory.remembered_on ?? memory.created_at).slice(0, 10), locale)} />
          ))}
        </ul>
      )}
      {photosOnly.length > 0 && <Photos photos={photosOnly} urls={urls} onView={setViewing} className="mt-3 grid grid-cols-3 gap-1.5" />}
      {/* After reading the others: one's own, with this place already chosen. */}
      {slug && (
        <Link
          to={`/moments/new?place=${encodeURIComponent(slug)}`}
          onPointerEnter={PastMemoryScreen.warm}
          onTouchStart={PastMemoryScreen.warm}
          className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-full bg-graphite text-[0.84rem] tracking-[0.04em] text-paper-lit outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
        >
          <span aria-hidden className="-mt-0.5 text-[1.1rem] font-light leading-none">+</span>
          {copy.memoryMap.addHere}
        </Link>
      )}
      {viewing && <PhotoViewer src={viewing.src} alt="" width={viewing.width} height={viewing.height} onClose={() => setViewing(null)} />}
    </section>
  )
}

function Memory({ memory, urls, date, onView }: { memory: PlaceMemory; urls: Record<string, string>; date: string; onView: (v: Viewing) => void }) {
  const copy = useMessages()
  return (
    <li className="rounded-xl bg-white/75 p-3.5 ring-1 ring-graphite/[0.07]">
      <p className="flex items-baseline justify-between gap-3">
        <span className="truncate text-[0.8rem] text-graphite">{memory.author?.trim() || copy.sheet.diaryAnonymous}</span>
        <span className="shrink-0 text-[0.6rem] tabular-nums tracking-[0.08em] text-graphite-faint">{date}</span>
      </p>
      {memory.note?.trim() && (
        <Translatable
          text={memory.note}
          source={{ kind: 'memory', id: memory.id, field: 'note' }}
          className="mt-1.5 whitespace-pre-wrap text-[0.84rem] font-light leading-relaxed text-graphite"
        />
      )}
      {memory.idea?.trim() && (
        <div className="mt-2 rounded-lg bg-[#fbf3de] px-3 py-2 ring-1 ring-[#e8d49a]/70">
          <p className="text-[0.6rem] tracking-[0.12em] text-graphite-soft">{copy.sheet.diaryIdea}</p>
          <Translatable text={memory.idea} source={{ kind: 'memory', id: memory.id, field: 'idea' }} className="mt-0.5 text-[0.76rem] leading-relaxed text-graphite" />
        </div>
      )}
      {memory.photos.length > 0 && <Photos photos={memory.photos} urls={urls} onView={onView} className="-mx-0.5 mt-2.5 flex gap-1.5 overflow-x-auto px-0.5 pb-1 [&>li]:size-20 [&>li]:shrink-0" />}
    </li>
  )
}

function Photos({ photos, urls, onView, className }: { photos: SharedPhoto[]; urls: Record<string, string>; onView: (v: Viewing) => void; className: string }) {
  return (
    <ul className={className}>
      {photos.map((photo) => {
        const thumb = urls[thumbPathOf(photo.storage_path)] ?? urls[photo.storage_path]
        const full = urls[photo.storage_path] ?? thumb
        return (
          <li key={photo.id} className="aspect-square overflow-hidden rounded-md bg-[#ebe3d6]">
            {thumb && (
              <button type="button" className="block size-full" onClick={() => full && onView({ src: full, width: photo.width, height: photo.height })}>
                <img src={thumb} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
