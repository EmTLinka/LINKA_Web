import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * A paper sheet rising over the page, for a choice that should not leave it.
 * Escape or a tap outside closes it; focus moves in, and back when it closes.
 */
export default function BottomSheet({ title, closeLabel, onClose, children }: { title: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [])

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-graphite/25 animate-[linka-fade-in_200ms_ease-out_both] motion-reduce:animate-none sm:items-center sm:p-6"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-paper-lit px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 text-graphite outline-none sm:rounded-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[1.05rem] font-light tracking-[0.04em]">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-graphite-soft outline-none focus-visible:ring-1 focus-visible:ring-graphite/40">
            <svg aria-hidden viewBox="0 0 10 10" className="size-3">
              <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
