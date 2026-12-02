import { useState } from 'react'

import BottomSheet from '@/components/ui/BottomSheet'
import MapPicker from '@/features/editor/MapPicker'
import type { PlaceChoice } from '@/features/memories/editorDraft'
import type { UserPlace } from '@/features/memories/extras'
import { nearest, type Point } from '@/features/memories/location'
import type { LocalizedPlace } from '@/features/places/localize'
import { formatDistance } from '@/features/places/nearby'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { randomUUID } from '@/features/editor/uuid'

/** Closer than this to a new mark, an existing place is offered first — to avoid duplicates. */
const SIMILAR_METRES = 800

type Spot = Point & { key: string; name: string; choice: PlaceChoice }

/**
 * Where a memory happened: LINKA's places, the person's own, or a new one of
 * their own (a name, and optionally a mark on the map) — or not yet.
 */
export default function PlacePicker({
  places,
  mine,
  near,
  onChoose,
  onClose,
}: {
  places: readonly LocalizedPlace[]
  mine: readonly UserPlace[]
  /** Where a photo says it was taken, if it says. */
  near: Point | null
  onChoose: (choice: PlaceChoice) => void
  onClose: () => void
}) {
  const t = useMemoryMessages().picker
  const { locale } = useLocale()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [point, setPoint] = useState<Point | null>(near)

  const q = query.trim().toLowerCase()
  const linka = places.filter((p) => !q || `${p.name} ${p.nameLatin ?? ''} ${p.locality ?? ''}`.toLowerCase().includes(q))
  const own = mine.filter((p) => !q || p.name.toLowerCase().includes(q))

  const spots: Spot[] = [
    ...places.map((p) => ({ key: p.id, name: p.name, lat: p.lat, lng: p.lng, choice: { kind: 'linka' as const, id: p.id } })),
    ...mine.flatMap((p) => (p.latitude === null || p.longitude === null ? [] : [{ key: p.id, name: p.name, lat: p.latitude, lng: p.longitude, choice: { kind: 'mine' as const, id: p.id } }])),
  ]
  const nearPhoto = near && !q ? nearest(near, spots, 3000).slice(0, 3) : []
  const typed = name.trim().toLowerCase()
  const similar = creating
    ? [
        ...(point ? nearest(point, spots, SIMILAR_METRES).map((c) => c.place) : []),
        ...(typed.length >= 2 ? spots.filter((s) => s.name.toLowerCase().includes(typed)) : []),
      ].filter((s, i, list) => list.findIndex((o) => o.key === s.key) === i).slice(0, 3)
    : []

  const field = 'block w-full rounded-xl bg-white/85 px-3.5 py-3 text-[16px] font-light text-graphite outline-none ring-1 ring-graphite/12 focus:ring-graphite/35'
  const chip = 'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-white/85 px-3.5 text-left text-[0.86rem] text-graphite ring-1 ring-graphite/10 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
  const heading = 'mb-2 mt-5 text-[0.66rem] tracking-[0.18em] text-graphite-soft'

  return (
    <BottomSheet title={creating ? t.create : t.title} closeLabel={t.close} onClose={onClose}>
      {!creating ? (
        <>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t.search} placeholder={t.search} className={field} />
          <p className="mt-1.5 text-[0.66rem] text-graphite-faint">{t.searchScope}</p>

          {nearPhoto.length > 0 && (
            <>
              <h3 className={heading}>{t.near}</h3>
              <ul className="space-y-2">
                {nearPhoto.map(({ place, metres }) => (
                  <li key={place.key}>
                    <button type="button" onClick={() => onChoose(place.choice)} className={chip}>
                      <span lang="ja">{place.name}</span>
                      <span className="text-[0.68rem] text-graphite-soft">{formatDistance(metres, locale)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {own.length > 0 && (
            <>
              <h3 className={heading}>{t.mine}</h3>
              <ul className="space-y-2">
                {own.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => onChoose({ kind: 'mine', id: p.id })} className={chip}>{p.name}</button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h3 className={heading}>{t.linka}</h3>
          <ul className="space-y-2">
            {linka.map((p) => (
              <li key={p.id}>
                <button type="button" lang="ja" onClick={() => onChoose({ kind: 'linka', id: p.id })} className={chip}>
                  <span>{p.name}</span>
                  <span className="text-[0.62rem] uppercase tracking-[0.14em] text-graphite-soft">{p.nameLatin}</span>
                </button>
              </li>
            ))}
          </ul>
          {q && linka.length === 0 && own.length === 0 && <p className="mt-3 text-[0.76rem] text-graphite-soft">{t.noMatch}</p>}

          <button
            type="button"
            onClick={() => {
              setCreating(true)
              setName(query.trim())
            }}
            className="mt-5 flex min-h-12 w-full items-center justify-center rounded-full text-[0.84rem] text-graphite ring-1 ring-graphite/25"
          >
            ＋ {t.create}
          </button>
          <button type="button" onClick={() => onChoose({ kind: 'pending' })} className="mt-2 min-h-11 w-full text-[0.76rem] text-graphite-soft underline underline-offset-4">
            {t.later}
          </button>
        </>
      ) : (
        <>
          <label className="block text-[0.7rem] text-graphite-soft">
            {t.name}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t.namePlaceholder} className={`${field} mt-1.5`} />
          </label>
          <p className="mb-2 mt-4 text-[0.7rem] text-graphite-soft">{point ? t.pinned : t.pickOnMap}</p>
          <MapPicker value={point} onChange={setPoint} />
          <p className="mt-1.5 text-[0.66rem] text-graphite-faint">{t.noPin}</p>

          {similar.length > 0 && (
            <div className="mt-4 rounded-xl bg-[#fbf3de] p-3 ring-1 ring-[#e8d49a]">
              <p className="text-[0.72rem] leading-snug">{t.similar}</p>
              <ul className="mt-2 space-y-2">
                {similar.map((s) => (
                  <li key={s.key}>
                    <button type="button" lang="ja" onClick={() => onChoose(s.choice)} className={chip}>{s.name}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            disabled={!name.trim()}
            onClick={() => onChoose({ kind: 'new', id: randomUUID(), name: name.trim(), lat: point?.lat ?? null, lng: point?.lng ?? null })}
            className="mt-4 flex min-h-12 w-full items-center justify-center rounded-full bg-graphite text-[0.86rem] text-paper-lit disabled:opacity-40"
          >
            {t.use}
          </button>
        </>
      )}
    </BottomSheet>
  )
}
