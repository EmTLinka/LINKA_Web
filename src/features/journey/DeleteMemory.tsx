import { useState } from 'react'

import { memoryRemoved } from '@/data/journey'
import { useAuth } from '@/features/auth/useAuth'
import { deleteMemory, type MemoryRecord } from '@/features/memories/api'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

/** Delete, asked twice. The map and Moments read the same records, so both follow. */
export default function DeleteMemory({ memory, onDeleted, className }: { memory: MemoryRecord; onDeleted?: () => void; className?: string }) {
  const t = useMemoryMessages().moments
  const cancel = useMemoryMessages().editor.cancel
  const { user } = useAuth()
  const [state, setState] = useState<'idle' | 'confirm' | 'busy' | 'failed'>('idle')

  async function remove() {
    if (!user) return
    setState('busy')
    try {
      await deleteMemory(memory)
      memoryRemoved(user.id, memory.id)
      onDeleted?.()
    } catch {
      setState('failed')
    }
  }

  if (state === 'idle') {
    return (
      <button type="button" onClick={() => setState('confirm')} className={className ?? 'min-h-11 px-1 text-[0.74rem] text-[#a0442c]/85 underline underline-offset-4'}>
        {t.delete}
      </button>
    )
  }
  return (
    <div className="w-full rounded-xl bg-white/75 p-3.5 ring-1 ring-graphite/10">
      <p className="text-[0.78rem] leading-snug text-graphite">{memory.kind === 'past' ? t.deleteConfirm : t.deleteVisitConfirm}</p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={state === 'busy'} onClick={() => void remove()} className="min-h-11 rounded-full bg-[#a0442c] px-4 text-[0.78rem] text-white disabled:opacity-50">
          {state === 'busy' ? t.deleting : t.delete}
        </button>
        <button type="button" onClick={() => setState('idle')} className="min-h-11 rounded-full px-4 text-[0.78rem] text-graphite ring-1 ring-graphite/20">
          {cancel}
        </button>
      </div>
      {state === 'failed' && <p role="alert" className="mt-2 text-[0.72rem] text-[#a0442c]">{t.deleteFailed}</p>}
    </div>
  )
}
