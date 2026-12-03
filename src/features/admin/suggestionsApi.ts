import { getSupabase } from '@/lib/supabase'
import type { Database } from '@/types/database.types'

/**
 * Reviewing suggestions as an admin (20261204100000_admin_review_suggestions.sql).
 * Every call is checked on the server with is_admin(); an admin never
 * reviews their own suggestion.
 */

type Row = Database['public']['Functions']['admin_suggestions']['Returns'][number]

export type AdminSuggestionPhoto = {
  id: string
  storage_path: string
  width: number
  height: number
  review_status: 'pending' | 'approved' | 'rejected'
  public_path: string | null
}

export type AdminSuggestion = Omit<Row, 'photos'> & { photos: AdminSuggestionPhoto[] }

/** The stages an admin can move a suggestion to from here. Published needs a LINKA place: staff tooling. */
export const REVIEW_STATUSES = ['open', 'under_review', 'contacting_partner', 'approved', 'declined', 'duplicate'] as const
export type ReviewStatus = (typeof REVIEW_STATUSES)[number]

export async function fetchAdminSuggestions(): Promise<AdminSuggestion[]> {
  const { data, error } = await (await getSupabase()).rpc('admin_suggestions')
  if (error) throw error
  return (data ?? []).map((row) => ({ ...row, photos: (row.photos ?? []) as AdminSuggestionPhoto[] }))
}

export async function reviewSuggestion(input: {
  id: string
  status: ReviewStatus
  publicArea: string
  publicReason: string
  publicPoint: { lat: number; lng: number } | null
}): Promise<void> {
  const { error } = await (await getSupabase()).rpc('admin_review_suggestion', {
    p_id: input.id,
    p_status: input.status,
    p_public_area: input.publicArea.trim() || undefined,
    p_public_reason: input.publicReason.trim() || undefined,
    p_public_latitude: input.publicPoint?.lat,
    p_public_longitude: input.publicPoint?.lng,
  })
  if (error) throw error
}

/** A short-lived link to the private original, for the reviewer's eyes only. */
export async function privatePhotoUrls(paths: string[]): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map()
  const { data, error } = await (await getSupabase()).storage.from('suggestion-photos').createSignedUrls(paths, 60 * 30)
  if (error) throw error
  return new Map((data ?? []).flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])))
}

/**
 * Approve: copy the private original (already re-encoded on the proposer's
 * phone, so it carries no EXIF or location) into the public community-media
 * bucket, then record that copy. Reject: record it, and remove a public copy.
 */
export async function reviewSuggestionPhoto(suggestionId: string, photo: AdminSuggestionPhoto, approve: boolean): Promise<void> {
  const supabase = await getSupabase()
  let publicPath: string | undefined
  if (approve) {
    publicPath = photo.public_path ?? `suggestions/${suggestionId}/${photo.id}.jpg`
    if (!photo.public_path) {
      const original = await supabase.storage.from('suggestion-photos').download(photo.storage_path)
      if (original.error) throw original.error
      const upload = await supabase.storage.from('community-media').upload(publicPath, original.data, { contentType: 'image/jpeg', upsert: false })
      if (upload.error) throw upload.error
    }
  }
  const { error } = await supabase.rpc('admin_review_suggestion_photo', { p_photo_id: photo.id, p_approve: approve, p_public_path: publicPath })
  if (error) throw error
  if (!approve && photo.public_path) await supabase.storage.from('community-media').remove([photo.public_path])
}
