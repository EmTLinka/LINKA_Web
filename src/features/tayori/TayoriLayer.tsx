import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { GRAIN } from '@/components/notebook/Notebook'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher'
import { back } from '@/content/shima-no-tayori.json'
import { TayoriBody } from '@/features/tayori/TayoriScreen'
import { pick } from '@/features/tayori/text'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useLocale } from '@/lib/i18n/LocaleContext'

/**
 * しまのたより opened from a place: the issue rises gently over the page the
 * reader was on, instead of replacing it. Back (the button, Escape or the
 * browser's own) lets it settle away, and the place is exactly as it was:
 * where they had scrolled to, anything half-written, and a Touch is not
 * recorded again. The page itself is still /:lang/tayori for sharing.
 */
export default function TayoriLayer({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale()
  const reduced = usePrefersReducedMotion()
  const [leaving, setLeaving] = useState(false)
  const backButton = useRef<HTMLButtonElement>(null)

  function close() {
    if (reduced) return onClose()
    setLeaving(true)
  }

  // The page underneath stays where it is and does not scroll behind the layer.
  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    backButton.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pick(back, locale)}
      onAnimationEnd={() => leaving && onClose()}
      className={
        leaving
          ? 'fixed inset-0 z-[70] animate-[tayori-settle_240ms_ease-in_both] overflow-y-auto overscroll-contain bg-paper-lit'
          : 'fixed inset-0 z-[70] animate-[tayori-rise_520ms_cubic-bezier(0.22,1,0.36,1)_both] overflow-y-auto overscroll-contain bg-paper-lit motion-reduce:animate-none'
      }
    >
      <div aria-hidden className="pointer-events-none fixed inset-0" style={{ backgroundImage: GRAIN }} />
      <div className="relative mx-auto w-full max-w-md pb-16 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex min-h-12 items-center justify-between px-3">
          <button
            ref={backButton}
            type="button"
            onClick={close}
            className="-ml-1 flex min-h-11 items-center gap-2 rounded-lg px-2 text-[0.72rem] tracking-[0.12em] text-graphite-soft outline-none focus-visible:ring-1 focus-visible:ring-graphite/30"
          >
            <svg aria-hidden viewBox="0 0 6 10" className="h-2.5 w-2">
              <path d="M5 1L1 5l4 4" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {pick(back, locale)}
          </button>
          <LanguageSwitcher className="rounded-full bg-paper-lit/80" />
        </div>
        <TayoriBody shown={locale} />
      </div>
    </div>,
    document.body,
  )
}
