import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useMySuggestions, entryDate } from '@/data/journey'
import type { MapPlace } from '@/features/home/useMapMemories'
import { faceOf } from '@/features/journal/entry'
import { shortDateOf } from '@/features/memories/shortDate'
import ShareState from '@/features/journey/ShareState'
import { PrivatePhoto } from '@/features/memories/PrivatePhoto'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { cn } from '@/lib/cn'
import { stageOf } from '@/lib/i18n/communityMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { HTML_LANG } from '@/lib/i18n/locale'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * A place with memories, opened from the map: its name and how many, then
 * 場所の紹介 (what LINKA publishes, or that it is one's own) and 私の記録.
 */
export default function MemoryPlaceCard({ place, onClose }: { place: MapPlace; onClose: () => void }) {
  const t = useMemoryMessages().map
  const moments = useMemoryMessages().moments
  const copy = useMessages()
  const cc = useCommunityMessages()
  const { locale } = useLocale()
  const [tab, setTab] = useState<'about' | 'records'>('records')
  const suggestions = useMySuggestions()
  const suggestion = place.own?.suggestion_id ? suggestions.data?.find((s) => s.id === place.own!.suggestion_id) : null

  const covers = place.entries.flatMap((entry) => faceOf(entry, locale).photos.slice(0, 1))
  const urls = usePhotoUrls(covers)
  const add = place.linka ? `/moments/new?place=${encodeURIComponent(place.linka.slug)}` : `/moments/new?mine=${place.own?.id ?? ''}`
  const tabClass = (on: boolean) => cn('min-h-11 flex-1 border-b-2 text-[0.8rem] outline-none focus-visible:ring-1 focus-visible:ring-graphite/40', on ? 'border-graphite text-graphite' : 'border-transparent text-graphite-soft')

  return (
    <section
      aria-label={place.name}
      className="absolute inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-h-[min(58dvh,calc(100dvh-17rem-env(safe-area-inset-bottom)))] max-w-md flex-col rounded-2xl bg-[rgba(252,249,242,0.97)] shadow-[0_0_0_0.5px_rgba(51,48,43,0.07),0_12px_36px_-14px_rgba(80,112,128,0.35)] backdrop-blur-[12px] animate-[linka-fade-in_300ms_ease-out_both] motion-reduce:animate-none"
    >
      <div className="flex items-center gap-3 p-3">
        {covers[0] ? (
          <PrivatePhoto photo={covers[0]} urls={urls} loading="eager" className="h-16 w-24 shrink-0 rounded-xl object-cover" />
        ) : (
          <span aria-hidden className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl bg-meadow/70">✎</span>
        )}
        <div className="min-w-0 flex-1">
          <h2 lang="ja" className="truncate text-[1.05rem] tracking-[0.06em] text-graphite">{place.name}</h2>
          <p className="text-[0.74rem] text-graphite-soft">{t.count(place.count)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="flex size-11 shrink-0 items-center justify-center self-start rounded-full text-graphite-soft outline-none focus-visible:ring-1 focus-visible:ring-graphite/40">
          <svg aria-hidden viewBox="0 0 10 10" className="size-2.5">
            <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div role="tablist" className="flex px-3">
        <button type="button" role="tab" aria-selected={tab === 'about'} onClick={() => setTab('about')} className={tabClass(tab === 'about')}>{t.about}</button>
        <button type="button" role="tab" aria-selected={tab === 'records'} onClick={() => setTab('records')} className={tabClass(tab === 'records')}>{t.records}</button>
      </div>

      <div role="tabpanel" className="overflow-y-auto overscroll-contain px-3 pb-3 pt-2.5">
        {tab === 'about' ? (
          place.linka ? (
            <>
              <p lang={place.linka.summary ? HTML_LANG[place.linka.summary.locale] : undefined} className="text-[0.82rem] font-light leading-relaxed text-graphite">
                {place.linka.summary?.text ?? t.noAbout}
              </p>
              <Link to={`/place/${place.linka.slug}`} className="mt-2 inline-flex min-h-11 items-center text-[0.76rem] underline decoration-graphite/30 underline-offset-4">
                {t.openPlace} ›
              </Link>
            </>
          ) : (
            <>
              <p className="text-[0.8rem] text-graphite-soft">{t.ownPlace}</p>
              {suggestion && (
                <Link to={`/community/suggestions/${suggestion.id}`} className="mt-2 inline-flex min-h-11 items-center text-[0.76rem] underline decoration-graphite/30 underline-offset-4">
                  {t.proposal(['declined', 'duplicate', 'withdrawn'].includes(suggestion.status) ? copy.suggest.status[suggestion.status as 'declined'] : cc.stageShort[stageOf(suggestion.status)])} ›
                </Link>
              )}
            </>
          )
        ) : (
          <ul className="divide-y divide-graphite/10">
            {place.entries.map((entry) => {
              const face = faceOf(entry, locale)
              const date = entryDate(entry)
              return (
                <li key={entry.id}>
                  <Link to={`/moments/${entry.id}`} className="flex min-h-14 items-center gap-3 py-2 outline-none focus-visible:ring-1 focus-visible:ring-graphite/40">
                    <span className="w-20 shrink-0 text-[0.74rem] tabular-nums text-graphite">
                      {date ? `${date.slice(0, 4)} ` : ''}
                      <span className="block">{date ? shortDateOf(date, entry.kind === 'past' ? entry.precision : 'day', locale) : face.date ?? moments.noDate}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[0.76rem] font-light leading-snug text-graphite">{entry.memory?.note}</span>
                      <ShareState memory={entry.memory} />
                    </span>
                    <span aria-hidden className="text-graphite-soft">›</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link to={add} className="mt-2 flex min-h-11 items-center justify-center rounded-full bg-graphite text-[0.8rem] text-paper-lit">
          ＋ {t.addHere}
        </Link>
      </div>
    </section>
  )
}
