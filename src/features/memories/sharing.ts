import type { MemoryRecord } from '@/features/memories/api'

export type Sharing = 'private' | 'inReview' | 'shared' | 'rejected'

/** What a person may be told about who can see an entry — never "shared" before it is. */
export function sharingOf(memory: Pick<MemoryRecord, 'visibility' | 'review_status'> | null): Sharing {
  if (memory?.visibility !== 'public') return 'private'
  if (memory.review_status === 'pending') return 'inReview'
  if (memory.review_status === 'rejected') return 'rejected'
  return 'shared'
}
