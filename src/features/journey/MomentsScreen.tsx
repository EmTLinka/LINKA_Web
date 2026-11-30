import { useState } from 'react'
import { Link } from 'react-router-dom'

import { GRAIN } from '@/components/notebook/Notebook'
import BrandHeader from '@/components/ui/BrandHeader'
import LoadFailed from '@/components/ui/LoadFailed'
import { entryDate, useMyPlaces, type JourneyEntry } from '@/data/journey'
import { useAuth } from '@/features/auth/useAuth'
import DraftLink from '@/features/journey/DraftLink'
import MomentCard from '@/features/journey/MomentCard'
import SignInGate from '@/features/journey/SignInGate'
import { useJourney } from '@/features/journey/useJourney'
import { areaIdOf, entryPlaceOf } from '@/features/memories/entryPlace'
import { usePhotoUrls } from '@/features/memories/usePhotoUrls'
import { REGIONS } from '@/features/world/geo/regions'
import AppShell from '@/layouts/AppShell'
import { useLocale } from '@/lib/i18n/LocaleContext'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'
import { useMessages } from '@/lib/i18n/useMessages'

/** One page of the list. More is asked for, never scrolled into. */
const PAGE = 10

/**
 * Moments — the person's own photo diary, by the date of the visit (never the
 * date it was uploaded), narrowed by year and area. Private to them; no
 * counts of anyone else, no likes, no ranking.
 */
export default function MomentsScreen() {
  const copy = useMessages()
  const cc = useCommunityMessages()
  const t = useMemoryMessages().moments
  const add = useMemoryMessages().home.add
  const { locale } = useLocale()
  const journey = useJourney()
  const { session } = useAuth()
  const myPlaces = useMyPlaces()
  const mine = myPlaces.data ?? []
  const [year, setYear] = useState('all')
  const [area, setArea] = useState('all')
  const [pages, setPages] = useState(1)

  const located = journey.moments.map((entry) => ({ entry, where: entryPlaceOf(entry, mine) }))
  const yearOf = (entry: JourneyEntry) => entryDate(entry)?.slice(0, 4) ?? '—'
  const yearsAll = [...new Set(located.map(({ entry }) => yearOf(entry)))].sort().reverse()
  const areasAll = [...new Set(located.map(({ where }) => areaIdOf(where)))]
  const areaName = (id: string) => {
    if (id === 'elsewhere') return t.elsewhere
    if (id === 'none') return t.noArea
    const found = REGIONS.flatMap((c) => c.areas).find((a) => a.id === id)
    return found ? (locale === 'en' ? found.nameLatin : found.name) : id
  }

  // A filter whose last entry was just deleted falls back to all.
  const shownYear = yearsAll.includes(year) ? year : 'all'
  const shownArea = areasAll.includes(area) ? area : 'all'
  const matching = located.filter(({ entry, where }) => (shownYear === 'all' || yearOf(entry) === shownYear) && (shownArea === 'all' || areaIdOf(where) === shownArea))
  const visible = matching.slice(0, pages * PAGE)

  // Only the photographs on screen are fetched, as small thumbnails.
  const urls = usePhotoUrls(
    visible.flatMap(({ entry }) => {
      const memory = entry.memory
      if (!memory) return []
      return [...memory.memory_photos].sort((a, b) => (a.id === memory.cover_photo_id ? -1 : b.id === memory.cover_photo_id ? 1 : a.position - b.position)).slice(0, 3)
    }),
  )

  const years: { year: string; entries: typeof visible }[] = []
  for (const item of visible) {
    const label = yearOf(item.entry)
    const last = years.at(-1)
    if (last?.year === label) last.entries.push(item)
    else years.push({ year: label, entries: [item] })
  }

  const select = 'min-h-11 rounded-full bg-white/80 px-4 text-[16px] font-light text-graphite ring-1 ring-graphite/15 outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'
  const addLink = 'flex min-h-11 items-center gap-1.5 rounded-full bg-graphite px-4 text-[0.78rem] tracking-[0.04em] text-paper-lit shadow-[0_8px_18px_-10px_rgba(51,48,43,0.7)] outline-none focus-visible:ring-2 focus-visible:ring-graphite/40'

  return (
    <AppShell active="moments">
      <div className="h-full overflow-y-auto overscroll-contain bg-paper-lit">
        <div aria-hidden className="pointer-events-none fixed inset-0" style={{ backgroundImage: GRAIN }} />
        <div className="relative mx-auto max-w-md px-5 pb-36 pt-[max(1rem,env(safe-area-inset-top))]">
          <BrandHeader />
          <header className="mt-4 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-[1.9rem] font-light tracking-[0.04em] text-graphite">{copy.moments.title}</h1>
              <p className="mt-0.5 text-[0.82rem] tracking-[0.08em] text-graphite-soft">{t.subtitle}</p>
            </div>
            <Link to="/moments/new" className={addLink}>
              <span aria-hidden className="text-[1rem] leading-none">＋</span>
              {add}
            </Link>
          </header>

          <DraftLink />

          {!session && <SignInGate />}
          {session && journey.error !== null && !journey.ready && <LoadFailed onRetry={journey.reload} />}
          {session && !journey.ready && journey.error === null && (
            <div className="mt-10 h-64 animate-pulse rounded-xl bg-graphite/[0.04] motion-reduce:animate-none" />
          )}

          {session && journey.ready && journey.moments.length === 0 && (
            <div className="mt-20 text-center">
              <p className="text-[0.92rem] font-light leading-relaxed text-graphite">{cc.diary.empty}</p>
              <p className="mt-3 text-[0.78rem] font-light leading-relaxed text-graphite-soft">
                {cc.diary.emptyTouch}
                <br />
                {cc.diary.emptyAdd}
              </p>
              <Link to="/home" className="mt-6 inline-block min-h-11 text-[0.78rem] leading-[2.75rem] text-graphite underline decoration-graphite/30 underline-offset-4">
                {copy.moments.emptyAction}
              </Link>
            </div>
          )}

          {session && journey.ready && journey.moments.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              <select aria-label={t.yearFilter} value={shownYear} onChange={(e) => { setYear(e.target.value); setPages(1) }} className={select}>
                <option value="all">{t.allYears}</option>
                {yearsAll.map((y) => <option key={y} value={y}>{y === '—' ? t.noDate : t.yearOption(y)}</option>)}
              </select>
              <select aria-label={t.areaFilter} value={shownArea} onChange={(e) => { setArea(e.target.value); setPages(1) }} className={select}>
                <option value="all">{t.allAreas}</option>
                {areasAll.map((a) => <option key={a} value={a}>{areaName(a)}</option>)}
              </select>
            </div>
          )}
          {session && journey.ready && journey.moments.length > 0 && matching.length === 0 && (
            <p className="mt-12 text-center text-[0.8rem] text-graphite-soft">{t.noMatch}</p>
          )}

          {years.map(({ year: label, entries }) => (
            <section key={label} className="mt-8">
              <h2 className="mb-5 flex items-center gap-3 text-[0.7rem] font-normal tabular-nums tracking-[0.34em] text-graphite-soft">
                {label}
                <span aria-hidden className="h-px flex-1 bg-[repeating-linear-gradient(90deg,#a79f94_0_3px,transparent_3px_6px)]" />
              </h2>
              <ol className="space-y-10">
                {entries.map(({ entry, where }) => (
                  <li key={entry.id}>
                    <MomentCard entry={entry} where={where} urls={urls} />
                  </li>
                ))}
              </ol>
            </section>
          ))}

          {matching.length > visible.length && (
            <button type="button" onClick={() => setPages((n) => n + 1)} className="mt-10 flex min-h-12 w-full items-center justify-center rounded-full text-[0.82rem] text-graphite ring-1 ring-graphite/20">
              {t.more}
            </button>
          )}
        </div>
      </div>
    </AppShell>
  )
}
