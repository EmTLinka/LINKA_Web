import { useState } from 'react'

import { useAuth } from '@/features/auth/useAuth'
import { REPORT_REASONS, reportContent, type ReportReason, type ReportTarget } from '@/features/moderation/api'
import { useCommunityMessages } from '@/lib/i18n/useCommunityMessages'

/**
 * A signed-in reader reports a public suggestion or review by choosing one
 * reason. The reason is what orders the admin queue.
 */
export default function ReportButton({ kind, id }: { kind: ReportTarget; id: string }) {
  const { session } = useAuth()
  const t = useCommunityMessages().report
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason>('spam')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  if (!session) return null
  if (state === 'sent') {
    return <p className="mb-8 mt-16 px-5 text-center text-[0.66rem] text-graphite-faint">{t.sent}</p>
  }

  return (
    <div className="mb-8 mt-16 px-5 text-center">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="min-h-9 text-[0.66rem] text-graphite-faint">
          {t.button}
        </button>
      ) : (
        <fieldset className="rounded-xl bg-white/70 px-4 py-3 text-left ring-1 ring-graphite/10">
          <legend className="text-[0.66rem] tracking-[0.14em] text-graphite-soft">{t.title}</legend>
          <div className="mt-2 space-y-1.5">
            {REPORT_REASONS.map((option) => (
              <label key={option} className="flex min-h-10 items-center gap-2 text-[0.82rem] text-graphite">
                <input type="radio" name={`report-${id}`} checked={reason === option} onChange={() => setReason(option)} className="accent-graphite" />
                {t.reasons[option]}
              </label>
            ))}
          </div>
          {state === 'failed' && <p role="alert" className="mt-2 text-[0.72rem] text-[#a0442c]">{t.failed}</p>}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={state === 'sending'}
              onClick={() => {
                setState('sending')
                void reportContent(kind, id, reason)
                  .then(() => setState('sent'))
                  .catch(() => setState('failed'))
              }}
              className="min-h-10 rounded-full bg-graphite px-4 text-[0.78rem] text-paper-lit disabled:opacity-50"
            >
              {state === 'sending' ? t.sending : t.send}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="min-h-10 px-3 text-[0.78rem] text-graphite-soft">
              {t.close}
            </button>
          </div>
        </fieldset>
      )}
    </div>
  )
}
