import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * Asks once more before something that cannot be undone, in the middle of
 * the screen where it cannot be missed. Cancel has the focus, so Enter or a
 * stray tap does not confirm; Escape or a tap outside cancels.
 */
export default function ConfirmDialog({
  message,
  confirmLabel,
  busyLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  message: string
  confirmLabel: string
  busyLabel: string
  cancelLabel: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancel = useRef<HTMLButtonElement>(null)
  const latest = useRef({ busy, onCancel })
  useEffect(() => {
    latest.current = { busy, onCancel }
  }, [busy, onCancel])

  useEffect(() => {
    cancel.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !latest.current.busy) latest.current.onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(51,48,43,0.32)] px-8" onClick={() => !busy && onCancel()}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-describedby="confirm-message"
        className="w-full max-w-xs rounded-2xl bg-paper-lit p-5 shadow-[0_18px_40px_-12px_rgba(51,48,43,0.45)]"
        onClick={(event) => event.stopPropagation()}
      >
        <p id="confirm-message" className="text-[0.88rem] leading-relaxed text-graphite">
          {message}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-11 rounded-full bg-[#a0442c] text-[0.82rem] text-white disabled:opacity-50"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
          <button
            ref={cancel}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11 rounded-full text-[0.82rem] text-graphite ring-1 ring-graphite/20 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
