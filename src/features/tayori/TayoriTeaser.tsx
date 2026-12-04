import { Link } from 'react-router-dom'

import { progress, section_name, teaser } from '@/content/shima-no-tayori.json'
import { pick, tayoriPath } from '@/features/tayori/text'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'

/**
 * The way into しまのたより from a place, under its introduction:
 *
 *   touched   the Touch screen (the reader is standing there)
 *   direct    the place page and the map's place card
 *
 * Only the keys it needs are imported from the JSON, so the place chunks do
 * not carry the whole page.
 */
export default function TayoriTeaser({ variant, className }: { variant: 'touched' | 'direct'; className?: string }) {
  const { locale } = useLocale()
  const land = progress.land
  const share = (land.value / land.target) * 100

  return (
    <Link
      to={tayoriPath(locale)}
      className={cn(
        'flex flex-col gap-1.5 rounded-sm bg-graphite px-3.5 py-2.5 text-paper-lit shadow-[0_12px_24px_-18px_rgba(51,48,43,0.9)] outline-none focus-visible:ring-2 focus-visible:ring-graphite/50 focus-visible:ring-offset-2',
        className,
      )}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span>
          <span className="text-[0.9rem] font-semibold tracking-[0.12em]">{pick(section_name, locale)}</span>
          {locale !== 'en' && <span className="ml-2 text-[0.68rem] italic text-paper-lit/70">Ripple</span>}
        </span>
        <span className="shrink-0 text-[0.68rem] text-[#E8C9A8]">{pick(variant === 'touched' ? teaser.open : teaser.read, locale)}</span>
      </span>
      <span className="text-[0.72rem] leading-snug">{pick(variant === 'touched' ? teaser.touched : teaser.direct, locale)}</span>
      <span className="flex items-center gap-2.5">
        <span aria-hidden className="relative h-[3px] flex-1 bg-[#4a4640]">
          <span className="absolute inset-y-0 left-0 bg-[#E8C9A8]" style={{ width: `${share}%` }} />
          {/* The same ripple as the page's bar, at the head; none under reduced motion. */}
          <span
            className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 animate-[tayori-ring_2s_ease-out_infinite] rounded-full border border-[#E8C9A8] motion-reduce:hidden"
            style={{ left: `${share}%` }}
          />
        </span>
        <span className="text-[0.72rem] tabular-nums text-[#E8C9A8]">
          {pick(land.label, locale)} {land.value.toFixed(1)}% / {land.target}
        </span>
      </span>
      <span className="text-[0.6rem] text-paper-lit/70">{pick(teaser.latest, locale)}</span>
    </Link>
  )
}
