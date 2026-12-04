import { Link } from 'react-router-dom'

import { progress, section_name, teaser } from '@/content/shima-no-tayori.json'
import { pick, tayoriPath } from '@/features/tayori/text'
import { cn } from '@/lib/cn'
import { useLocale } from '@/lib/i18n/LocaleContext'

/**
 * The way into しまのたより from where people already are:
 *
 *   touched   under a place just touched (the Touch screen)
 *   direct    on the globe, for someone who opened LINKA from anywhere
 *
 * Only the keys it needs are imported from the JSON, so the Touch screen's
 * chunk does not carry the whole page.
 */
export default function TayoriTeaser({ variant, className }: { variant: 'touched' | 'direct'; className?: string }) {
  const { locale } = useLocale()
  const land = progress.land
  const share = (land.value / land.target) * 100
  // On the globe it rests like the buttons beside it (paper, translucent);
  // under a touched place it is the dark card of the page it opens.
  const paper = variant === 'direct'

  return (
    <Link
      to={tayoriPath(locale)}
      className={cn(
        'pointer-events-auto flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-graphite/50 focus-visible:ring-offset-2',
        paper
          ? 'gap-1.5 rounded-2xl bg-paper-lit/90 px-4 py-3 text-graphite shadow-[0_8px_18px_-14px_rgba(51,48,43,0.55)] ring-1 ring-graphite/15 backdrop-blur-sm'
          : 'gap-2.5 rounded-sm bg-graphite px-4 py-3.5 text-paper-lit shadow-[0_14px_28px_-18px_rgba(51,48,43,0.9)]',
        className,
      )}
    >
      <span className="flex items-baseline justify-between gap-3">
        <span>
          <span className={cn('font-semibold tracking-[0.12em]', paper ? 'text-[0.92rem]' : 'text-[1.05rem]')}>{pick(section_name, locale)}</span>
          {locale !== 'en' && <span className={cn('ml-2 text-[0.74rem] italic', paper ? 'text-graphite-soft' : 'text-paper-lit/70')}>Ripple</span>}
        </span>
        <span className={cn('shrink-0 text-[0.72rem]', paper ? 'text-[#7A1631]' : 'text-[#E8C9A8]')}>{pick(variant === 'touched' ? teaser.open : teaser.read, locale)}</span>
      </span>
      <span className={cn('leading-relaxed', paper ? 'text-[0.72rem] text-graphite-soft' : 'text-[0.78rem]')}>{pick(variant === 'touched' ? teaser.touched : teaser.direct, locale)}</span>
      <span className="flex items-center gap-2.5">
        <span aria-hidden className={cn('relative h-[3px] flex-1', paper ? 'bg-graphite/10' : 'bg-[#4a4640]')}>
          <span className={cn('absolute inset-y-0 left-0', paper ? 'bg-[#7A1631]/70' : 'bg-[#E8C9A8]')} style={{ width: `${share}%` }} />
        </span>
        <span className={cn('tabular-nums', paper ? 'text-[0.74rem] text-graphite' : 'text-[0.82rem] text-[#E8C9A8]')}>
          {pick(land.label, locale)} {land.value.toFixed(1)}% / {land.target}
        </span>
      </span>
      {!paper && <span className="text-[0.66rem] text-paper-lit/70">{pick(teaser.latest, locale)}</span>}
    </Link>
  )
}
