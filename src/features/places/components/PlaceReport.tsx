import { useState, type FormEvent } from 'react'

import BottomSheet from '@/components/ui/BottomSheet'
import { useAuth } from '@/features/auth/useAuth'
import { useSignInToAct } from '@/features/auth/useSignInToAct'
import { fileReport, type ReportKind } from '@/features/memories/extras'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** Wrong information or something inappropriate: tell LINKA. Read by staff only. */
export default function PlaceReport({ placeId, memoryId = null }: { placeId: string; memoryId?: string | null }) {
  const t = useMemoryMessages().report
  const close = useMemoryMessages().picker.close
  const signInLabel = useMemoryMessages().editor.signIn
  const { user } = useAuth()
  const signIn = useSignInToAct()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<ReportKind>('correction')
  const [body, setBody] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'limited'>('idle')

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    setState('sending')
    try {
      await fileReport({ kind, body, placeId, memoryId })
      setState('sent')
      setBody('')
    } catch (error) {
      setState((error as { code?: string }).code === 'PT429' ? 'limited' : 'failed')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          setState('idle')
          setKind(memoryId ? 'inappropriate' : 'correction')
        }}
        className={memoryId ? 'block min-h-11 text-[0.66rem] text-graphite-faint underline underline-offset-4' : 'mx-auto mt-4 block min-h-11 text-[0.72rem] text-graphite-soft underline underline-offset-4'}
      >
        {memoryId ? t.openMemory : t.open}
      </button>
      {open && (
        <BottomSheet title={t.open} closeLabel={close} onClose={() => setOpen(false)}>
          {!user ? (
            <>
              <p className="text-[0.8rem] text-graphite-soft">{t.signIn}</p>
              <button type="button" onClick={() => signIn('/auth/signin')} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-graphite text-[0.86rem] text-paper-lit">
                {signInLabel}
              </button>
            </>
          ) : state === 'sent' ? (
            <p role="status" className="py-4 text-[0.86rem]">{t.sent}</p>
          ) : (
            <form onSubmit={(e) => void send(e)}>
              <div role="radiogroup" aria-label={t.open} className="flex flex-wrap gap-2">
                {(['correction', 'inappropriate', 'other'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn('min-h-11 rounded-full px-4 text-[0.76rem]', kind === k ? 'bg-graphite text-paper-lit' : 'ring-1 ring-graphite/20')}>
                    {t.kinds[k]}
                  </button>
                ))}
              </div>
              <textarea aria-label={t.body} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} rows={4} required placeholder={t.body} className="mt-3 block w-full rounded-xl bg-white/85 px-3.5 py-3 text-[16px] font-light outline-none ring-1 ring-graphite/12 focus:ring-graphite/35" />
              {(state === 'failed' || state === 'limited') && <p role="alert" className="mt-2 text-[0.74rem] text-[#a0442c]">{state === 'limited' ? t.limited : t.failed}</p>}
              <button type="submit" disabled={state === 'sending' || !body.trim()} className="mt-3 flex h-12 w-full items-center justify-center rounded-full bg-graphite text-[0.86rem] text-paper-lit disabled:opacity-40">
                {t.send}
              </button>
            </form>
          )}
        </BottomSheet>
      )}
    </>
  )
}
