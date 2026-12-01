import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { useMyMemories, useMyVisits } from '@/data/journey'
import { usePlaces } from '@/data/places'
import type { MemoryRecord } from '@/features/memories/api'
import { thumbPathOf } from '@/features/memories/photos'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { HTML_LANG, type Locale } from '@/lib/i18n/locale'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useMessages } from '@/lib/i18n/useMessages'
import { cn } from '@/lib/cn'

type Precision = 'day' | 'month' | 'year'
type Tab = 'about' | 'mine'

/**
 * The sheet a memory pin opens: the place's own introduction, and the
 * memories kept there. It does not say the place was touched.
 */
export default function PlaceMemorySheet({
  placeId,
  onClose,
  onOpenProfile,
}: {
  placeId: string
  onClose: () => void
  /** Opens this place's profile and leaves the memory sheet. */
  onOpenProfile?: () => void
}) {
  const copy = useMessages()
  const { locale } = useLocale()
  const { index } = usePlaces()
  const memories = useMyMemories()
  const visits = useMyVisits()
  const [tab, setTab] = useState<Tab>('mine')
  const place = index?.byId.get(placeId) ?? null

  const visitDate = useMemo(() => {
    const dates = new Map<string, string>()
    for (const visit of visits.data ?? []) dates.set(visit.id, visit.local_date)
    return dates
  }, [visits.data])

  const rows = useMemo(() => {
    const list = (memories.data ?? []).filter((memory) => memory.place_id === placeId && isPlacedMemory(memory))
    return list
      .map((memory) => ({ memory, date: memoryDate(memory, visitDate) }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.memory.created_at.localeCompare(a.memory.created_at))
  }, [memories.data, placeId, visitDate])

  const covers = useMemo(
    () =>
      rows.flatMap(({ memory }) => {
        const cover = memory.memory_photos.find((photo) => photo.id === memory.cover_photo_id) ?? memory.memory_photos[0]
        return cover ? [cover] : []
      }),
    [rows],
  )
  const urls = usePhotoUrls(covers)
  const thumb = coverUrl(rows[0]?.memory ?? null, urls) ?? place?.hero?.src ?? null

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!place) return null

  return (
    <section
      role="dialog"
      aria-label={place.name}
      className="absolute bottom-[calc(4.9rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex w-3/4 max-h-[74dvh] -translate-x-1/2 flex-col overflow-hidden rounded-2xl bg-paper-lit pb-4 shadow-[0_0_0_0.5px_rgba(51,48,43,0.07),0_12px_36px_-14px_rgba(80,112,128,0.3)]"
    >
      <header className="flex items-start gap-3 px-4 pb-3 pt-4">
        <span className={cn('size-14 shrink-0 overflow-hidden rounded-xl', thumb ? 'bg-white' : 'bg-[#d7ebc8]')}>
          {thumb && <img src={thumb} alt="" className="size-full object-cover" />}
        </span>
        <span className="min-w-0 flex-1 pt-0.5">
          <span className="block truncate text-[1.05rem] tracking-[0.02em] text-graphite">{place.name}</span>
          <span className="mt-0.5 block text-[0.78rem] text-graphite-soft">{copy.memoryMap.count(rows.length)}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.place.close}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-[1.15rem] text-graphite-soft outline-none focus-visible:ring-1 focus-visible:ring-graphite/30"
        >
          ×
        </button>
      </header>

      <div role="tablist" aria-label={place.name} className="grid grid-cols-2 border-b border-graphite/10 px-2">
        {(['about', 'mine'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={tab === option}
            onClick={() => setTab(option)}
            className={cn(
              'min-h-11 text-[0.84rem] tracking-[0.04em] outline-none focus-visible:ring-1 focus-visible:ring-graphite/30',
              tab === option ? 'border-b-2 border-graphite text-graphite' : 'text-graphite-soft',
            )}
          >
            {option === 'about' ? copy.memoryMap.about : copy.memoryMap.mine}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2">
        {tab === 'about' ? (
          <div className="py-4">
            <p
              lang={place.summary ? HTML_LANG[place.summary.locale] : undefined}
              className="text-[0.9rem] font-light leading-relaxed text-graphite"
            >
              {place.summary?.text ?? copy.memoryMap.noAbout}
            </p>
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="mt-5 flex min-h-11 w-full items-center justify-center rounded-full text-[0.88rem] tracking-[0.04em] text-graphite ring-1 ring-graphite/20 outline-none focus-visible:ring-2 focus-visible:ring-graphite/30"
              >
                {copy.memoryMap.openProfile}
              </button>
            )}
          </div>
        ) : (
          <ul>
            {rows.map(({ memory, date }) => {
              const parts = dateParts(date, memory.kind === 'past' ? precisionOf(memory.date_precision) : 'day', locale)
              const line = memory.note?.trim() || (memory.mood ? copy.memory.moods[memory.mood] : '')
              const openId = memory.kind === 'visit' && memory.visit_id ? memory.visit_id : memory.id
              return (
                <li key={memory.id} className="border-b border-graphite/10">
                  <Link to={`/moments/${openId}`} className="flex items-center gap-3 py-3.5 outline-none focus-visible:ring-1 focus-visible:ring-graphite/30">
                    <span className="w-[4.6rem] shrink-0 leading-tight">
                      <span className="block text-[0.72rem] text-graphite-soft">{parts.year}</span>
                      {parts.day && <span className="mt-0.5 block text-[0.92rem] text-graphite">{parts.day}</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      {line && <span className="block truncate text-[0.92rem] text-graphite">{line}</span>}
                      <span
                        className={cn(
                          'mt-1 inline-block rounded-full px-2.5 py-0.5 text-[0.68rem]',
                          memory.visibility === 'public' ? 'bg-[#d7ebc8] text-graphite' : 'bg-graphite/8 text-graphite-soft',
                        )}
                      >
                        {memory.visibility === 'public' ? copy.memoryMap.published : copy.memoryMap.onlyMe}
                      </span>
                    </span>
                    <span aria-hidden className="text-graphite-faint">›</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="px-4 pt-3">
        <Link
          to={`/moments/new?place=${encodeURIComponent(place.slug)}`}
          className="flex min-h-12 items-center justify-center rounded-full bg-graphite text-[0.92rem] tracking-[0.02em] text-paper-lit outline-none focus-visible:ring-2 focus-visible:ring-graphite/40"
        >
          + {copy.memoryMap.addHere}
        </Link>
      </div>
    </section>
  )
}

export function isPlacedMemory(memory: MemoryRecord): boolean {
  if (!memory.place_id) return false
  if (memory.kind === 'past') return true
  return Boolean(memory.note?.trim() || memory.mood || memory.memory_photos.length > 0)
}

export function memoryDate(memory: MemoryRecord, visitDate: ReadonlyMap<string, string>): string {
  if (memory.kind === 'past') return memory.remembered_on ?? ''
  return (memory.visit_id && visitDate.get(memory.visit_id)) || memory.created_at.slice(0, 10)
}

function precisionOf(value: string | null): Precision {
  return value === 'year' || value === 'month' ? value : 'day'
}

function dateParts(iso: string, precision: Precision, locale: Locale): { year: string; day: string } {
  const [year, month, day] = iso.split('-')
  if (!year) return { year: '', day: '' }
  if (precision === 'year' || !month) return { year, day: '' }
  const monthNumber = Number(month)
  if (locale === 'en') {
    const name = new Date(Date.UTC(2000, monthNumber - 1, 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' })
    return { year, day: precision === 'month' || !day ? name : `${Number(day)} ${name}` }
  }
  const label = `${monthNumber}月`
  return { year, day: precision === 'month' || !day ? label : `${label}${Number(day)}日` }
}

function coverUrl(memory: MemoryRecord | null, urls: Record<string, string>): string | null {
  if (!memory) return null
  const cover = memory.memory_photos.find((photo) => photo.id === memory.cover_photo_id) ?? memory.memory_photos[0]
  if (!cover) return null
  return urls[thumbPathOf(cover.storage_path)] ?? urls[cover.storage_path] ?? null
}
