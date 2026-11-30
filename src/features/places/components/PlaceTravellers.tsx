import { useEffect, useState } from 'react'

import { fetchTravellerMemories, type TravellerMemory } from '@/features/memories/api'
import MemoryGallery from '@/features/memories/MemoryGallery'
import { PrivatePhoto } from '@/features/memories/PrivatePhoto'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import PlaceReport from '@/features/places/components/PlaceReport'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/**
 * 旅人の思い出 — memories their authors chose to share and LINKA has reviewed.
 * Photographs, and the words when offered. No name, no date, no idea.
 */
export default function PlaceTravellers({ placeId }: { placeId: string }) {
  const t = useMemoryMessages().traveller
  const [memories, setMemories] = useState<TravellerMemory[] | null>(null)
  const [viewing, setViewing] = useState<{ memory: number; photo: number } | null>(null)

  useEffect(() => {
    let active = true
    fetchTravellerMemories(placeId).then((next) => active && setMemories(next), () => active && setMemories([]))
    return () => {
      active = false
    }
  }, [placeId])

  const urls = usePhotoUrls((memories ?? []).flatMap((m) => m.photos.slice(0, 3)))
  if (!memories) return null

  return (
    <section className="px-5 pt-2" aria-label={t.title}>
      <h2 className="mt-8 text-[0.66rem] tracking-[0.22em] text-graphite-soft">{t.title}</h2>
      {memories.length === 0 ? (
        <p className="mt-3 text-[0.76rem] text-graphite-faint">{t.none}</p>
      ) : (
        <ul className="mt-3 space-y-5">
          {memories.map((memory, i) => (
            <li key={memory.id} data-traveller={memory.id}>
              {memory.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {memory.photos.slice(0, 3).map((photo, n) => (
                    <button key={photo.id} type="button" onClick={() => setViewing({ memory: i, photo: n })} aria-label={`${t.photo} ${n + 1}`} className="overflow-hidden rounded-lg">
                      <PrivatePhoto photo={photo} urls={urls} className="block aspect-square w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              {memory.note && <p className="mt-2 whitespace-pre-wrap text-[0.84rem] font-light leading-relaxed text-graphite">{memory.note}</p>}
              <PlaceReport placeId={placeId} memoryId={memory.id} />
            </li>
          ))}
        </ul>
      )}
      {viewing && (
        <MemoryGallery
          photos={memories[viewing.memory].photos}
          index={viewing.photo}
          alt={t.photo}
          onIndex={(photo) => setViewing({ ...viewing, photo })}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  )
}
