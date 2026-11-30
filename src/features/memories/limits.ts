/**
 * What may be added to a memory. The same numbers are enforced by the server:
 * the memory-photos bucket (JPEG / WebP, 10 MB) and the memory_photo_limit
 * trigger (12 per memory, 200 per account per day).
 */
export const MAX_PHOTOS = 12
/** The original file, before this device re-encodes it (≤ 2048 px JPEG, far under the bucket's 10 MB). */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024
export const ACCEPT_PHOTOS = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

const ACCEPTED_TYPE = /^image\/(jpe?g|png|webp|heic|heif)$/i
const ACCEPTED_NAME = /\.(jpe?g|png|webp|heic|heif)$/i

export type FileProblem = 'type' | 'size'

/** Some phones give a HEIC file no type at all, so the name is accepted too. */
export function fileProblem(file: { type: string; size: number; name: string }): FileProblem | null {
  if (file.type ? !ACCEPTED_TYPE.test(file.type) : !ACCEPTED_NAME.test(file.name)) return 'type'
  if (file.size > MAX_SOURCE_BYTES) return 'size'
  return null
}
