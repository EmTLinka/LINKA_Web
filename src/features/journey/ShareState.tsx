import type { MemoryRecord } from '@/features/memories/api'
import { sharingOf } from '@/features/memories/sharing'
import { cn } from '@/lib/cn'
import { useMemoryMessages } from '@/lib/i18n/useMemoryMessages'

export default function ShareState({ memory }: { memory: MemoryRecord | null }) {
  const t = useMemoryMessages().moments
  const sharing = sharingOf(memory)
  return (
    <span
      data-sharing={sharing}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.62rem] tracking-[0.04em]',
        sharing === 'private' ? 'text-graphite-soft ring-1 ring-graphite/15' : sharing === 'shared' ? 'bg-meadow text-graphite' : 'bg-[#fbf3de] text-graphite ring-1 ring-[#e8d49a]',
      )}
    >
      {sharing === 'private' && <span aria-hidden>🔒</span>}
      {t[sharing]}
    </span>
  )
}
