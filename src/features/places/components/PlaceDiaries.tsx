import { useState } from 'react'

import { useResource } from '@/data/store'
import { fetchSharedPhotos } from '@/features/memories/api'
import { thumbPathOf } from '@/features/memories/photos'
import PhotoViewer from '@/features/memories/PhotoViewer'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * みんなの写真 — the photographs public memories offered to this place, on
 * the card the map opens. Photos only, as the database gives them: a
 * memory's words, mood, date and author stay with its author. Memories live
 * here, by their place; suggestions live in Community.
 */
export default function PlaceDiaries({ placeId }: { placeId: string }) {
  const copy = useMessages()
  const shared = useResource(`public:shared-photos:${placeId}`, () => fetchSharedPhotos(placeId), 60_000)
  const photos = shared.data ?? []
  const urls = usePhotoUrls(photos)
  const [viewing, setViewing] = useState<{ src: string; width: number; height: number } | null>(null)

  if (shared.data === undefined) return null

  return (
    <section className="mt-7">
      <h3 className="text-[0.62rem] uppercase tracking-[0.2em] text-graphite-soft">{copy.sheet.diaries}</h3>
      {photos.length === 0 ? (
        <p className="mt-2 text-[0.72rem] text-graphite-faint">{copy.sheet.diariesNone}</p>
      ) : (
        <ul className="-mx-1 mt-3 grid grid-cols-3 gap-1.5 px-1">
          {[...photos].reverse().map((photo) => {
            const thumb = urls[thumbPathOf(photo.storage_path)] ?? urls[photo.storage_path]
            const full = urls[photo.storage_path] ?? thumb
            return (
              <li key={photo.id} className="aspect-square overflow-hidden rounded-md bg-[#ebe3d6]">
                {thumb && (
                  <button type="button" className="block size-full" onClick={() => full && setViewing({ src: full, width: photo.width, height: photo.height })}>
                    <img src={thumb} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {viewing && <PhotoViewer src={viewing.src} alt="" width={viewing.width} height={viewing.height} onClose={() => setViewing(null)} />}
    </section>
  )
}
