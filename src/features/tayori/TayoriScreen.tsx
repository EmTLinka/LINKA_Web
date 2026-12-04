import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import tayori from '@/content/shima-no-tayori.json'
import CommunityFrame from '@/features/community/components/CommunityFrame'
import { localeFromUrl, markTayoriSeen, pick, tayoriPath, type Text } from '@/features/tayori/text'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/cn'
import { HTML_LANG, type Locale } from '@/lib/i18n/locale'
import { useLocale } from '@/lib/i18n/LocaleContext'

/**
 * /:lang/tayori — しまのたより / Ripple / 涟漪.
 *
 * Sado's long record of nature work beside Japan's 30by30 goal. Read-only:
 * posting is off. Opens from a plain link — it never reads touch state —
 * and every word and figure comes from src/content/shima-no-tayori.json.
 *
 * It is printed on Community's paper (CommunityFrame) so it sits with the
 * rest of LINKA; the handoff's burgundy and gold are its own accents.
 */

const BURGUNDY = '#7A1631'
const GOLD = '#8A6A2A'
const GOLD_RULE = '#B08A3E'
const CARD = 'rounded-sm bg-white/60 shadow-[0_1px_2px_rgba(51,48,43,0.08)]'

/**
 * Years and figures in a serif, without a webfont (LINKA loads none — see
 * the README): EB Garamond where the reader has it, the system's own serif
 * otherwise, with the right CJK serif for each language.
 */
const SERIF: Record<Locale, string> = {
  ja: "'EB Garamond', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', ui-serif, Georgia, serif",
  en: "'EB Garamond', ui-serif, Georgia, 'Times New Roman', serif",
  'zh-Hans': "'EB Garamond', 'Songti SC', 'Noto Serif SC', 'STSong', ui-serif, Georgia, serif",
}

export default function TayoriScreen() {
  const { lang } = useParams()
  const { locale, setLocale } = useLocale()
  const navigate = useNavigate()
  const urlLocale = localeFromUrl(lang)

  // The link's language first (for this visit only, never saved); after that
  // the link follows the language switch, so a copied URL says what it shows.
  const applied = useRef(false)
  useEffect(() => {
    if (!applied.current) {
      applied.current = true
      if (urlLocale && urlLocale !== locale) {
        setLocale(urlLocale, { remember: false })
        return
      }
    }
    if (urlLocale !== locale) navigate(tayoriPath(locale), { replace: true })
  }, [urlLocale, locale, setLocale, navigate])

  const shown = urlLocale ?? locale

  return (
    <CommunityFrame nav="tayori">
      <TayoriBody shown={shown} />
    </CommunityFrame>
  )
}

/**
 * The issue itself: masthead, progress, timeline, news, glossary, actions.
 * Shared by the page and by the layer that rises over a place (TayoriLayer).
 */
export function TayoriBody({ shown }: { shown: Locale }) {
  useEffect(() => markTayoriSeen(tayori.meta.updated), [])

  const t = (text: Text) => pick(text, shown)
  const serif: CSSProperties = { fontFamily: SERIF[shown] }

  return (
    <div lang={HTML_LANG[shown]}>
      {/* Masthead: a double rule above, the name, the line under it, the issue. */}
      <header className="mx-5 flex items-end justify-between gap-4 border-b border-graphite/15 border-t-[3px] border-t-graphite pb-3 pt-3.5 [border-top-style:double]">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[0.6rem] uppercase tracking-[0.3em] text-graphite-soft">
            <span aria-hidden className="touchpoint-mark normal-case tracking-normal text-graphite">:)))</span>
            LINKA
          </p>
          <h1 className={cn('mt-1 text-[1.9rem] font-semibold leading-[1.1] text-graphite', shown === 'en' ? 'italic' : 'tracking-[0.12em]')} style={serif}>
            {t(tayori.section_name)}
          </h1>
          <p className="mt-1 text-[0.72rem] text-graphite-soft">
            {shown !== 'en' && (
              <span className="italic" style={serif}>
                Ripple{' '}
              </span>
            )}
            {shown !== 'en' && '— '}
            {t(tayori.tagline)}
          </p>
        </div>
        <p className="shrink-0 text-[0.7rem] tracking-[0.12em] text-graphite-faint" style={serif}>
          {t(tayori.issue)}
        </p>
      </header>

      <Progress t={t} serif={serif} />
      <Timeline t={t} serif={serif} />
      <News t={t} serif={serif} />
      <Glossary t={t} serif={serif} />
      <Actions t={t} serif={serif} />
    </div>
  )
}

type Part = { t: (text: Text) => string; serif: CSSProperties }

/** Counts 0 → 1 over 1.6 s (ease-out) once the card is on screen; 1 at once for reduced motion. */
function useGrow(ref: RefObject<HTMLElement | null>, reduced: boolean): number {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    if (reduced) return
    const el = ref.current
    if (!el) return
    let frame = 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        const start = performance.now()
        const step = (now: number) => {
          const x = Math.min(1, (now - start) / 1600)
          setProgress(1 - Math.pow(1 - x, 3))
          if (x < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
      },
      { threshold: 0.35 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [ref, reduced])
  return reduced ? 1 : progress
}

function Progress({ t, serif }: Part) {
  const p = tayori.progress
  const reduced = usePrefersReducedMotion()
  const card = useRef<HTMLDivElement>(null)
  const k = useGrow(card, reduced)
  const done = k >= 1

  return (
    <section aria-labelledby="tayori-progress" className="mx-5 mt-5">
      <div ref={card} className="rounded-sm bg-graphite px-4 pb-3.5 pt-4 text-paper-lit shadow-[0_14px_28px_-20px_rgba(51,48,43,0.8)]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="tayori-progress" className="text-[0.72rem] tracking-[0.08em] text-[#E8C9A8]">
            {t(p.title)}
          </h2>
          <p className="text-[0.66rem] text-paper-lit/70">{t(p.countdown)}</p>
        </div>

        {(['land', 'sea'] as const).map((key) => {
          const m = p[key]
          const colour = key === 'land' ? '#E8C9A8' : '#8FB8B2'
          const share = (m.value / m.target) * 100 * k
          return (
            <div key={key} className="mt-3.5">
              <div className="flex items-baseline justify-between">
                <p className="text-[0.8rem]">{t(m.label)}</p>
                <p className="tabular-nums">
                  <span className="text-[1.85rem] font-semibold leading-none" style={serif}>
                    {(m.value * k).toFixed(1)}
                  </span>
                  <span className="text-[0.72rem] text-paper-lit/70"> % ／ {m.target}%</span>
                </p>
              </div>
              <div
                role="meter"
                aria-label={t(m.label)}
                aria-valuemin={0}
                aria-valuemax={m.target}
                aria-valuenow={m.value}
                aria-valuetext={`${m.value}% / ${m.target}%`}
                className={cn('relative', key === 'land' ? 'h-[22px]' : 'h-3')}
              >
                <span aria-hidden className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-[#4a4640]" />
                <span aria-hidden className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2" style={{ width: `${share}%`, background: colour }} />
                {/* The goal: a short upright line at the right end (sea only). */}
                {key === 'sea' && (
                  <span aria-hidden className="absolute right-0 top-1/2 h-3.5 w-0.5 -translate-y-1/2" style={{ background: colour }} />
                )}
                {/* At the head of each bar, a ring that ripples out once it has grown. */}
                <span aria-hidden className="absolute top-1/2 size-[22px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${share}%` }}>
                  {done && !reduced && (
                    <span className="absolute left-[3px] top-[3px] size-4 animate-[tayori-ring_2s_ease-out_infinite] rounded-full border" style={{ borderColor: colour }} />
                  )}
                  {key === 'land' && <IbisMark />}
                </span>
              </div>
            </div>
          )
        })}

        <p className="mt-3.5 flex items-baseline gap-2.5 border-t border-[#4a4640] pt-2.5 text-[0.72rem] leading-relaxed">
          <span className="shrink-0 px-1.5 py-px text-[0.64rem] text-paper-lit" style={{ background: BURGUNDY }}>
            {t(p.sado_label)}
          </span>
          <span>
            {t(p.sado_line)}{' '}
            <SourceLink href={p.sado_source_url} label={t(tayori.sources_label)} className="text-[#E8C9A8]" />
          </span>
        </p>
        <p className="mt-2 text-[0.64rem] leading-relaxed text-paper-lit/70">
          <a href={p.source_url} target="_blank" rel="noreferrer" className="underline decoration-paper-lit/30 underline-offset-4">
            {t(p.source)}
          </a>
          <span className="ml-3 inline-block">{t(p.target_note)}</span>
        </p>
      </div>
    </section>
  )
}

/**
 * The crested ibis (トキ) in flight: toki-iro wing, red face, crest, the long
 * down-curved beak. Its beak tip rests at the bar's head (the ring's centre),
 * so nothing runs past the progress.
 */
function IbisMark() {
  return (
    <svg viewBox="0 0 44 26" className="absolute -left-[39px] -top-[10px] h-[31px] w-[52px] overflow-visible">
      <path d="M8 17.2 L1.5 18.6 M8.4 17.8 L2 20" stroke="#C8413A" strokeWidth="0.9" strokeLinecap="round" />
      <path d="M19 15 C17 10 13.5 6 8 3.6 C14.5 4 20.5 8 23.5 14 Z" fill="#DE9C8E" />
      <path d="M10.5 16.6 L4 15 L4.6 17.4 L3.8 19 Z" fill="#F7E6E1" />
      <path d="M9.5 16.8 C13 13.6 20 13 26.5 14 C29 14.4 30.6 13.6 32 12.6 L33.4 14.2 C30.4 17.6 18 19.6 9.5 16.8 Z" fill="#F7E6E1" />
      <circle cx="34.2" cy="12.6" r="2.5" fill="#F7E6E1" />
      <path d="M32.6 11 C31.2 10.2 29.6 10.4 28.4 11.6 C29.8 11.4 30.4 12 29 13.2 C30.6 12.8 31.8 13 32.2 13.4 Z" fill="#F7E6E1" />
      <path d="M34.6 10.4 C36.6 10.4 37.6 11.8 37.2 13.8 C36 14.6 34.8 14 34.6 12.6 Z" fill="#C8413A" />
      <path d="M37 13 Q40.6 13.4 42.4 17.6" stroke="#2a2723" strokeWidth="1.25" fill="none" strokeLinecap="round" />
      <path d="M41.6 15.8 Q42.1 16.6 42.4 17.6" stroke="#C8413A" strokeWidth="1.25" fill="none" strokeLinecap="round" />
      <path d="M17.5 16 C17 10.5 15 5.6 11 1 L13.6 2.4 L14 1.2 L16.6 3.2 L17.2 2.2 L19.6 4.8 L20.4 4 C23.4 7.6 25 11.4 25.4 15 Z" fill="#F3B3A2" />
      <circle cx="35.4" cy="12.1" r="0.55" fill="#1d1b18" />
    </svg>
  )
}

function Timeline({ t, serif }: Part) {
  const scroller = useRef<HTMLUListElement>(null)
  // Start at the newest card: the end of the strip.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [])

  return (
    <section aria-labelledby="tayori-timeline" className="mt-9">
      <div className="flex items-baseline justify-between px-5">
        <Heading id="tayori-timeline">{t(tayori.timeline_title)}</Heading>
        <p aria-hidden className="text-[0.66rem] text-graphite-faint">
          {t(tayori.swipe_hint)}
        </p>
      </div>
      <ul
        ref={scroller}
        tabIndex={0}
        aria-labelledby="tayori-timeline"
        className="mt-3 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-5 px-5 pb-2 pt-1 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-graphite/30 [&::-webkit-scrollbar]:hidden"
      >
        {tayori.timeline.map((item, i) => {
          const heritage = item.kind === 'heritage'
          const accent = heritage ? GOLD : BURGUNDY
          const isNew = 'badge' in item && item.badge === 'NEW'
          return (
            <li
              key={`${item.year}-${i}`}
              className={cn('flex w-[9.5rem] shrink-0 snap-start flex-col gap-1.5 rounded-sm px-3 pb-3 pt-2.5', isNew ? 'border border-dashed bg-transparent' : 'bg-white/60 shadow-[0_1px_2px_rgba(51,48,43,0.08)]')}
              style={{ borderTop: `3px solid ${heritage ? GOLD_RULE : BURGUNDY}`, borderColor: isNew ? BURGUNDY : undefined }}
            >
              <p className="flex items-center gap-2 text-[1.15rem] font-semibold tabular-nums" style={{ ...serif, color: accent }}>
                {item.year}
                {isNew && (
                  <span className="px-1.5 py-px font-sans text-[0.6rem] font-medium tracking-[0.08em] text-paper-lit" style={{ background: BURGUNDY }}>
                    {t(tayori.new_badge)}
                  </span>
                )}
              </p>
              <p className="text-[0.74rem] leading-relaxed text-graphite">{t(item.text)}</p>
            </li>
          )
        })}
      </ul>
      <Sources className="px-5" label={t(tayori.sources_label)} items={tayori.timeline_sources.map((s) => ({ href: s.url, label: t(s.label) }))} />
    </section>
  )
}

function News({ t, serif }: Part) {
  return (
    <section aria-labelledby="tayori-news" className="mx-5 mt-10">
      <SectionRule id="tayori-news" title={t(tayori.news_title)} subtitle={t(tayori.section_subtitles.news)} serif={serif} />
      <ol>
        {tayori.news.map((item) => (
          <li key={item.date + item.source_url} className="flex gap-3 border-b border-graphite/10 py-3">
            <p className="w-14 shrink-0 text-[0.84rem] tabular-nums" style={{ ...serif, color: BURGUNDY }}>
              {item.date}
            </p>
            <p className="min-w-0 text-[0.8rem] leading-relaxed text-graphite">
              {t(item.text)} <SourceLink href={item.source_url} label={t(tayori.sources_label)} className="text-graphite-soft" />
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Glossary({ t, serif }: Part) {
  return (
    <section aria-labelledby="tayori-glossary" className="mx-5 mt-10">
      <SectionRule id="tayori-glossary" title={t(tayori.glossary_title)} subtitle={t(tayori.section_subtitles.glossary)} serif={serif} />
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {tayori.glossary.map((entry) => (
          <div key={entry.term.en} className={cn(CARD, 'px-3 py-3')}>
            <dt className="text-[0.92rem]" style={{ ...serif, color: BURGUNDY }}>
              {t(entry.term)}
            </dt>
            <dd className="mt-1 text-[0.72rem] leading-relaxed text-graphite-soft">{t(entry.def)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Actions({ t, serif }: Part) {
  return (
    <section aria-labelledby="tayori-actions" className="mx-5 mt-10">
      <SectionRule id="tayori-actions" title={t(tayori.actions_title)} subtitle={t(tayori.section_subtitles.actions)} serif={serif} />
      <ol className="mt-3 grid grid-cols-2 gap-2">
        {tayori.actions.map((action, i) => (
          <li key={action.title.en} className={cn(CARD, 'flex flex-col gap-1 px-3 py-3.5')}>
            <span aria-hidden className="text-[1.3rem] font-semibold leading-none" style={{ ...serif, color: BURGUNDY }}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <span className="mt-1 text-[0.88rem] text-graphite" style={serif}>
              {t(action.title)}
            </span>
            <span className="text-[0.72rem] leading-relaxed text-graphite-soft">{t(action.text)}</span>
          </li>
        ))}
      </ol>
      {/* Posting is off: a placeholder, no form, no request. */}
      <button
        type="button"
        disabled
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-sm border border-dashed border-graphite/30 text-[0.8rem] tracking-[0.06em] text-graphite-soft"
      >
        {t(tayori.post_disabled_label)}
      </button>
    </section>
  )
}

function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-[1.05rem] font-light tracking-[0.1em] text-graphite">
      {children}
    </h2>
  )
}

/** A section title on a ruled line, with its small italic second name. */
function SectionRule({ id, title, subtitle, serif }: { id: string; title: string; subtitle: string; serif: CSSProperties }) {
  return (
    <div className="flex items-baseline gap-2.5 border-b border-graphite pb-2">
      <Heading id={id}>{title}</Heading>
      {subtitle !== title && (
        <p className="text-[0.8rem] italic text-graphite-faint" style={serif}>
          {subtitle}
        </p>
      )}
    </div>
  )
}

function SourceLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn('whitespace-nowrap text-[0.66rem] underline decoration-current/30 underline-offset-4', className)}>
      {label} ↗
    </a>
  )
}

function Sources({ label, items, className }: { label: string; items: { href: string; label: string }[]; className?: string }) {
  return (
    <details className={cn('mt-2 text-[0.64rem] text-graphite-soft', className)}>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 tracking-[0.08em] [&::-webkit-details-marker]:hidden">
        <span aria-hidden>＋</span>
        {label}
      </summary>
      <ul className="grid gap-1 pl-1">
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href} target="_blank" rel="noreferrer" className="underline decoration-graphite/25 underline-offset-4">
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}
