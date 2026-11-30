import { useState } from 'react'
import { Link } from 'react-router-dom'

import LinkaLogo from '@/components/brand/LinkaLogo'
import { Stamp } from '@/components/notebook/Notebook'
import type { JourneyEntry } from '@/data/journey'
import { faceOf } from '@/features/journal/entry'
import DeleteMemory from '@/features/journey/DeleteMemory'
import ShareState from '@/features/journey/ShareState'
import { mapHrefOf, type EntryPlace } from '@/features/memories/entryPlace'
import MemoryGallery from '@/features/memories/MemoryGallery'
import { PrivatePhoto } from '@/features/memories/PrivatePhoto'
import { shortDateOf } from '@/features/memories/shortDate'
import { MOOD_EMOJI } from '@/lib/i18n/journeyMessages'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { HTML_LANG } from '@/lib/i18n/locale'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

/**
 * One page of the diary: date and place, the cover and the other photographs,
 * the words, who can see it, and what can be done with it. A LINKA Touch keeps
 * its :))) stamp; a journal entry is marked as such.
 */
export default function MomentCard({ entry, where, urls }: { entry: JourneyEntry; where: EntryPlace; urls: Record<string, string> }) {
  const t = useMemoryMessages().moments
  const copy = useMessages()
  const cc = useCommunityMessages()
  const { locale } = useLocale()
  const face = faceOf(entry, locale)
  const memory = entry.memory
  const [cover, ...rest] = face.photos
  const [viewing, setViewing] = useState<number | null>(null)
  const date = entry.kind === 'visit' ? shortDateOf(entry.visit.local_date, 'day', locale) : entry.date ? shortDateOf(entry.date, entry.precision, locale) : t.noDate
  const map = mapHrefOf(where)
  const action = 'flex min-h-11 items-center px-1 text-[0.74rem] text-graphite underline decoration-graphite/25 underline-offset-4 outline-none focus-visible:ring-1 focus-visible:ring-graphite/40'

  return (
    <article className="relative" data-entry={entry.id}>
      <h3 className="mb-2.5">
        <Link to={`/moments/${entry.id}`} className="flex min-h-11 flex-wrap items-center gap-x-4 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-graphite/30">
          <span className="text-[1.25rem] font-light tracking-[0.06em] tabular-nums text-graphite">{date}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-[0.88rem] text-graphite">
            <svg aria-hidden viewBox="0 0 16 20" className="h-4 w-3 shrink-0">
              <path d="M8 19s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0C1.5 13 8 19 8 19Z" fill="currentColor" />
              <circle cx="8" cy="8" r="2.2" fill="var(--color-paper-lit)" />
            </svg>
            <span lang="ja" className="truncate">{face.name}</span>
          </span>
        </Link>
      </h3>

      {cover && (
        <div className="relative">
          <button type="button" onClick={() => setViewing(0)} aria-label={t.enlarge(1)} className="block w-full overflow-hidden rounded-xl bg-paper-shade outline-none focus-visible:ring-2 focus-visible:ring-graphite/40">
            <PrivatePhoto photo={cover} urls={urls} alt={copy.memory.photoAlt(face.name)} className="block aspect-[4/3] w-full object-cover" />
          </button>
          {face.verified && <Stamp top="LINKA TOUCH" bottom={face.stamp ?? ''} size={66} className="pointer-events-none absolute -right-2 -top-5" angle={-12} />}
        </div>
      )}
      {rest.length > 0 && (
        <ul className="mt-1.5 grid grid-cols-2 gap-1.5">
          {rest.slice(0, 2).map((photo, i) => (
            <li key={photo.id} className="relative">
              <button type="button" onClick={() => setViewing(i + 1)} aria-label={t.enlarge(i + 2)} className="block w-full overflow-hidden rounded-xl bg-paper-shade outline-none focus-visible:ring-2 focus-visible:ring-graphite/40">
                <PrivatePhoto photo={photo} urls={urls} className="block aspect-[16/9] w-full object-cover" />
                {i === 1 && rest.length > 2 && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 text-[0.9rem] text-white">+{rest.length - 2}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {memory?.note && (
        <p lang={HTML_LANG[locale]} className="mt-3 line-clamp-6 whitespace-pre-wrap text-[0.88rem] font-light leading-relaxed text-graphite">
          {memory.note}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.62rem] tracking-[0.06em] text-graphite-soft">
        <ShareState memory={memory} />
        {face.verified ? (
          <span><span aria-hidden className="touchpoint-mark mr-1 text-graphite">:)))</span>{cc.diary.verifiedBadge}</span>
        ) : (
          <span><span aria-hidden className="mr-1.5 inline-block h-2 w-3 rotate-[-6deg] bg-[rgba(240,214,140,0.7)] align-middle" />{cc.diary.pastBadge}</span>
        )}
        {memory?.mood && <span>{MOOD_EMOJI[memory.mood]} {copy.memory.moods[memory.mood]}</span>}
        {entry.kind === 'visit' && entry.visit.is_test && <span>{copy.moments.test}</span>}
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-5">
        <Link to={entry.kind === 'past' ? `/moments/${entry.id}/edit` : `/moments/${entry.id}`} className={action}>
          {entry.kind === 'visit' && !memory ? cc.diary.writeMemory : t.edit}
        </Link>
        {map && <Link to={map} className={action}>{t.viewMap}</Link>}
        {!where.key && entry.kind === 'past' && <Link to={`/moments/${entry.id}/edit`} className={action}>{t.addPlace}</Link>}
        {memory && <DeleteMemory memory={memory} />}
      </div>

      <div aria-hidden className="mt-2 flex items-center gap-3">
        <span className="h-px flex-1 bg-graphite/10" />
        <LinkaLogo className="h-2.5 opacity-45" />
      </div>

      {viewing !== null && <MemoryGallery photos={face.photos} index={viewing} alt={copy.memory.photoAlt(face.name)} onIndex={setViewing} onClose={() => setViewing(null)} />}
    </article>
  )
}
