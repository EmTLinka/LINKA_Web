import { useEffect, useRef, useSyncExternalStore } from 'react'

import {
  discardMemoryDraft,
  memoryDraftHasContent,
  memoryDraftSnapshot,
  purgeExpiredMemoryDraft,
  subscribeMemoryDraft,
  writeMemoryDraftPhotos,
  writeMemoryDraftText,
  type MemoryDraftFields,
  type MemoryDraftText,
} from '@/features/memories/draft'

/** The signed-in person's unfinished journal entry, if it is still within 30 days. */
export function useMemoryDraft(userId: string | null): MemoryDraftText | null {
  useEffect(() => {
    if (userId) purgeExpiredMemoryDraft(userId)
  }, [userId])
  return useSyncExternalStore(
    subscribeMemoryDraft,
    () => memoryDraftSnapshot(userId),
    () => null,
  )
}

/**
 * Keeps a new journal entry on this device as it is written.
 *
 * The first settled state is the baseline: opening the form, or arriving with
 * a place already chosen, does not become a draft. A later change does. Undoing
 * every change puts the stored draft back, or removes it when there was none.
 */
export function usePersistMemoryDraft(input: {
  userId: string | undefined
  active: boolean
  restored: boolean
  settled: boolean
  pause: { current: boolean }
  fields: MemoryDraftFields
  photos: File[]
}): void {
  const { userId, active, restored, settled, pause, fields, photos } = input
  const files = useRef(photos)
  const fieldsNow = useRef(fields)
  const baseline = useRef<string | null>(null)
  const baselineFields = useRef<MemoryDraftFields | null>(null)
  const baselinePhotos = useRef<File[]>([])
  const baselineCount = useRef(0)
  const baselinePhotoSig = useRef<string | null>(null)
  /** Photos were stored differently from the baseline, so undoing must put the baseline files back. */
  const photosDiverged = useRef(false)
  const photoSig = photos.map((file) => `${file.name}:${file.size}:${file.lastModified}`).join('|')
  const signature = draftSignature(fields, photos.length, photoSig)
  files.current = photos
  fieldsNow.current = fields

  useEffect(() => {
    if (!userId || !active || !settled || pause.current) return
    const current = fieldsNow.current
    const count = files.current.length
    if (baseline.current === null) {
      baseline.current = signature
      baselineFields.current = current
      baselinePhotos.current = files.current
      baselineCount.current = count
      baselinePhotoSig.current = photoSig
      return
    }
    if (signature === baseline.current) {
      if (!restored) discardMemoryDraft(userId)
      else if (baselineFields.current) writeMemoryDraftText(userId, baselineFields.current, baselineCount.current)
      return
    }
    if (!memoryDraftHasContent({ ...current, photoCount: count })) {
      discardMemoryDraft(userId)
      return
    }
    writeMemoryDraftText(userId, current, count)
  }, [userId, active, restored, settled, pause, signature, photoSig])

  useEffect(() => {
    if (!userId || !active || !settled || pause.current || baselinePhotoSig.current === null) return
    if (photoSig === baselinePhotoSig.current) {
      if (!photosDiverged.current) return
      photosDiverged.current = false
      void writeMemoryDraftPhotos(userId, baselinePhotos.current).catch(() => {})
      return
    }
    if (!memoryDraftHasContent({ ...fieldsNow.current, photoCount: files.current.length })) return
    photosDiverged.current = true
    void writeMemoryDraftPhotos(userId, files.current).catch(() => {})
  }, [userId, active, settled, pause, photoSig])
}

function draftSignature(fields: MemoryDraftFields, photoCount: number, photoSig: string): string {
  return JSON.stringify({ ...fields, photoCount, photoSig })
}
