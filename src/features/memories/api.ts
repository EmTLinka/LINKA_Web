import { onPrivateReset } from '@/data/store'
import { preparePhoto, randomName, thumbPathOf } from '@/features/memories/photos'
import type { ProposalKind } from '@/features/journey/proposalKind'
import type { Mood } from '@/lib/i18n/journeyMessages'
import { getSupabase, type LinkaSupabaseClient } from '@/lib/supabase'
import type { Tables, TablesUpdate } from '@/types/database.types'

/**
 * A person's own memories: the note, the mood and the photographs of a visit.
 *
 * A memory stays with its author. RLS lets a user read and write only their
 * own rows. Photographs are shown through short-lived signed URLs.
 */

export type MemoryPhotoRow = Pick<Tables<'memory_photos'>, 'id' | 'storage_path' | 'width' | 'height' | 'position'>

/**
 * A memory is one of two kinds, never confused:
 *
 *   visit — the memory of a verified Visit (one per visit; the database
 *           enforces it). Its date is the visit's local date.
 *   past  — a journal entry: a place and a time the person records
 *           themselves, with no visit. It can never count as a verified
 *           place or reach analytics — the database gives it no visit and
 *           no way to gain one (`kind` is not updatable). Naming a LINKA
 *           place colours that place on the author's own map.
 *
 * `touch_event_id` is only set on memories created before visits existed; it
 * stays readable, but nothing new is keyed by it.
 */
export type MemoryRecord = Pick<
  Tables<'memories'>,
  | 'id'
  | 'note'
  | 'place_id'
  | 'visit_id'
  | 'touch_event_id'
  | 'cover_photo_id'
  | 'created_at'
  | 'updated_at'
  | 'kind'
  | 'place_label'
  | 'proposal_kind'
  | 'proposal_lat'
  | 'proposal_lng'
  | 'remembered_on'
  | 'date_precision'
  | 'visibility'
  | 'idea'
> & {
  /** Present once the mood migration is applied. */
  mood?: Mood | null
  memory_photos: MemoryPhotoRow[]
}

/**
 * `memories` and `memory_photos` are joined by two foreign keys (a photo's
 * memory_id, and a memory's cover_photo_id), so the embed must name which one
 * it means. Left bare, PostgREST refuses the whole request (PGRST201) — which
 * silently broke saving memories, uploading photos and Moments.
 */
const MEMORY_COLUMNS = '*, memory_photos!memory_photos_memory_id_fkey(id, storage_path, width, height, position)'

/**
 * This person's own memories. RLS already returns only the owner's rows (a
 * public memory shares its photos through shared_memory_photos, never its
 * row); the filter keeps it that way should a policy ever widen.
 */
export async function fetchMyMemories(userId: string): Promise<MemoryRecord[]> {
  const { data, error } = await (await getSupabase())
    .from('memories')
    .select(MEMORY_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as unknown as MemoryRecord[]
}

export async function fetchMemoryForVisit(visitId: string): Promise<MemoryRecord | null> {
  const { data, error } = await (await getSupabase())
    .from('memories')
    .select(MEMORY_COLUMNS)
    .eq('visit_id', visitId)
    .maybeSingle()
  if (error) throw error
  return data as unknown as MemoryRecord | null
}

export type SharedPhoto = { id: string; memory_id: string; storage_path: string; width: number; height: number; position: number }

/**
 * The photographs public memories offered to one place — what the map's
 * place card shows. Photos only: the note, the mood, the date and the
 * author stay on the owner's row (20261202120000_memory_visibility_choice).
 */
export async function fetchSharedPhotos(placeId: string): Promise<SharedPhoto[]> {
  const { data, error } = await (await getSupabase()).rpc('shared_memory_photos', { p_place_id: placeId })
  if (error) throw error
  return (data ?? []) as SharedPhoto[]
}

export type PlaceMemory = {
  id: string
  author: string | null
  note: string | null
  idea: string | null
  remembered_on: string | null
  created_at: string
  photos: SharedPhoto[]
}

/** Public memories a place shows with their words and their author's name. */
export async function fetchPlaceMemories(placeId: string): Promise<PlaceMemory[]> {
  const { data, error } = await (await getSupabase()).rpc('place_public_memories', { p_place_id: placeId })
  if (error) throw error
  return (data ?? []).map((row) => ({ ...row, photos: ((row.photos ?? []) as Omit<SharedPhoto, 'memory_id'>[]).map((photo) => ({ ...photo, memory_id: row.id })) }))
}

/** The insert lost to a memory that already exists for this visit (`memories_visit_id_key`). */
function isVisitAlreadyRemembered(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && error.code === '23505' && error.message?.includes('memories_visit_id_key'))
}

/** The server does not have the mood column yet (its migration is pending). */
function isMissingMoodColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === 'PGRST204' || error.code === '42703') && error.message?.includes('mood'))
}

/**
 * The server still only allows `private`, or the client may not write
 * `visibility` yet. The note is saved without it; the caller is told.
 */
function isVisibilityRejected(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const message = error.message ?? ''
  return (
    (error.code === '23514' && message.includes('visibility')) ||
    error.code === '42501' ||
    ((error.code === 'PGRST204' || error.code === '42703') && message.includes('visibility'))
  )
}

/**
 * `recovered`: the caller did not know this visit already had a memory, so
 * the one that existed was updated instead — and it may hold words or a mood
 * the caller has not shown yet.
 */
export type SavedMemory = { memory: MemoryRecord; moodSkipped: boolean; shareSkipped: boolean; recovered: boolean }

export type MemoryVisibility = 'private' | 'public'

/** The visit a memory belongs to: `record_touch()`'s `visit_id` and `place_id`. */
export type VisitRef = { visitId: string; placeId: string }

/**
 * Create or update the memory of one visit. Empty fields stay empty: nothing
 * is filled in on the user's behalf.
 *
 * A visit has at most one memory. If the caller did not know one already
 * existed — a second tab, a save racing the initial load, a photo and a save
 * at once — the insert is refused by the database and the existing memory is
 * updated instead, so a visit never gains a second memory. That update only
 * adds what the caller supplied: an empty note, no mood, or a blank idea
 * keeps what is there. An idea is written only when the caller passes one;
 * a blank idea clears a memory this form already holds, and an omitted idea
 * leaves the stored value.
 *
 * If the server cannot store a mood yet, the note and photos are still saved
 * and the caller is told (`moodSkipped`) so it can say so — never silently.
 * Every save writes `private`. A rejected visibility write is retried without
 * that column, which leaves the stored value. `shareSkipped` is true when an
 * existing public row could not be made private.
 */
export async function saveMemory(
  existing: MemoryRecord | null,
  visit: VisitRef,
  input: { note: string; mood: Mood | null; idea?: string },
): Promise<SavedMemory> {
  const supabase = await getSupabase()
  let target = existing
  let fields: { note: string; mood: Mood | null; idea?: string; visibility: 'private' } = { ...input, visibility: 'private' }
  const write = (withMood: boolean, withVisibility: boolean) => {
    const values: { note: string | null; mood?: Mood | null; idea?: string | null; visibility?: 'private' } = {
      note: fields.note.trim() || null,
    }
    if (fields.idea !== undefined) values.idea = fields.idea.trim() || null
    if (withMood && (fields.mood || target?.mood)) values.mood = fields.mood
    // Omitted, the column keeps whatever is already stored.
    if (withVisibility) values.visibility = 'private'
    // `mood` joins the generated types once its migration is applied.
    const row = values as TablesUpdate<'memories'>
    const query = target
      ? supabase.from('memories').update(row).eq('id', target.id)
      : supabase.from('memories').insert({ ...row, visit_id: visit.visitId, place_id: visit.placeId })
    return query.select(MEMORY_COLUMNS).single()
  }

  let { data, error } = await write(true, true)
  let recovered = false
  if (!target && isVisitAlreadyRemembered(error)) {
    target = await fetchMemoryForVisit(visit.visitId)
    if (target) {
      recovered = true
      fields = {
        note: input.note.trim() ? input.note : (target.note ?? ''),
        mood: input.mood ?? target.mood ?? null,
        visibility: 'private',
        ...(input.idea !== undefined ? { idea: input.idea.trim() ? input.idea : (target.idea ?? '') } : {}),
      }
      ;({ data, error } = await write(true, true))
    }
  }
  let moodSkipped = false
  if (isMissingMoodColumn(error) && fields.mood) {
    ;({ data, error } = await write(false, true))
    moodSkipped = true
  }
  let shareSkipped = false
  if (isVisibilityRejected(error) && fields.visibility) {
    ;({ data, error } = await write(!moodSkipped, false))
    // Omitting the column keeps the stored value. A new row defaults to private;
    // an existing public row stays public. Either can differ from what was asked.
    shareSkipped = !error && (data as { visibility?: string } | null)?.visibility !== fields.visibility
  }
  if (error) throw error
  return { memory: data as unknown as MemoryRecord, moodSkipped, shareSkipped, recovered }
}

const BUCKET = 'memory-photos'

/**
 * Upload one photo and attach it to the memory: the photo (EXIF stripped on
 * this device) and, next to it, a thumbnail for lists and the map. Becomes
 * the cover if the memory has none.
 *
 * The object key is `m/<memory id>/<file>`, not the author's account id.
 * Older photographs keep a key that starts with the account id.
 */
export async function addMemoryPhoto(
  memory: MemoryRecord,
  file: File,
  position = memory.memory_photos.length,
): Promise<MemoryPhotoRow> {
  const supabase = await getSupabase()
  const { blob, width, height, thumb } = await preparePhoto(file)
  const path = `m/${memory.id}/${randomName()}.jpg`

  const upload = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (upload.error) throw upload.error
  // The thumbnail is a convenience: without it, lists show the photo itself.
  if (thumb) await supabase.storage.from(BUCKET).upload(thumbPathOf(path), thumb, { contentType: 'image/jpeg', upsert: false }).catch(() => {})

  const { data, error } = await supabase
    .from('memory_photos')
    .insert({ memory_id: memory.id, storage_path: path, width, height, position })
    .select('id, storage_path, width, height, position')
    .single()
  if (error) {
    await supabase.storage.from(BUCKET).remove([path, thumbPathOf(path)])
    throw error
  }

  if (!memory.cover_photo_id) {
    await supabase.from('memories').update({ cover_photo_id: data.id }).eq('id', memory.id)
  }
  return data
}

export async function removeMemoryPhoto(photo: MemoryPhotoRow): Promise<void> {
  const supabase = await getSupabase()
  const { error } = await supabase.from('memory_photos').delete().eq('id', photo.id)
  if (error) throw error
  await supabase.storage.from(BUCKET).remove([photo.storage_path, thumbPathOf(photo.storage_path)])
}

/** The photo shown first, in lists and on the map. */
export async function setCover(memory: MemoryRecord, photoId: string): Promise<void> {
  const { error } = await (await getSupabase()).from('memories').update({ cover_photo_id: photoId }).eq('id', memory.id)
  if (error) throw error
}

/** The order photos are shown in (`position` is the only photo field a user may change, with alt). */
export async function reorderPhotos(photos: readonly MemoryPhotoRow[]): Promise<void> {
  const supabase = await getSupabase()
  const moved = photos.map((photo, position) => ({ photo, position })).filter(({ photo, position }) => photo.position !== position)
  const results = await Promise.all(moved.map(({ photo, position }) => supabase.from('memory_photos').update({ position }).eq('id', photo.id)))
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}

export type PastMemoryInput = {
  /** A published LINKA place, or null with the person's own words in `placeLabel`. */
  placeId: string | null
  placeLabel: string | null
  /** YYYY-MM-DD; a month or year is stored as its first day, with its precision. */
  rememberedOn: string | null
  precision: 'day' | 'month' | 'year'
  note: string
  mood: Mood | null
  /** A short private idea for the place. Empty is stored as null. */
  idea: string
  /** Kind of a newly proposed place. Null for a place already on LINKA. */
  proposalKind: ProposalKind | null
  /** The mark on the map. Null when they did not place one, or chose a LINKA place. */
  proposalPoint: { lng: number; lat: number } | null
  visibility: 'private' | 'public'
}

/**
 * Create or update a past journal entry. It is written with `kind = 'past'`
 * and no visit — the one shape the database accepts for it — so it can
 * never become verified presence. A LINKA place on it colours the map.
 *
 * `visibility` is written as the caller asked. A rejected visibility write is
 * retried without that column, which leaves the stored value. A database
 * without the proposal point columns is retried without those keys. Either
 * error can come first, so each is dropped on its own attempt.
 */
export async function savePastMemory(existing: MemoryRecord | null, input: PastMemoryInput): Promise<MemoryRecord> {
  const supabase = await getSupabase()
  const write = (withVisibility: boolean, withPoint = true) => {
    const fields: {
      place_id: string | null
      place_label: string | null
      remembered_on: string | null
      date_precision: PastMemoryInput['precision']
      note: string | null
      mood: Mood | null
      idea: string | null
      proposal_kind: ProposalKind | null
      proposal_lat?: number | null
      proposal_lng?: number | null
      visibility?: MemoryVisibility
      shows_words?: boolean
    } = {
      place_id: input.placeId,
      place_label: input.placeId ? null : input.placeLabel?.trim() || null,
      proposal_kind: input.placeId ? null : input.proposalKind,
      remembered_on: input.rememberedOn,
      date_precision: input.precision,
      note: input.note.trim() || null,
      mood: input.mood,
      idea: input.idea.trim() || null,
    }
    if (withPoint) {
      fields.proposal_lat = input.placeId ? null : input.proposalPoint?.lat ?? null
      fields.proposal_lng = input.placeId ? null : input.proposalPoint?.lng ?? null
    }
    if (withVisibility) {
      fields.visibility = input.visibility
      // Public now shows the name, words, idea and photos on the place (20261204130000).
      fields.shows_words = input.visibility === 'public'
    }
    const query = existing
      ? supabase.from('memories').update(fields).eq('id', existing.id)
      : supabase.from('memories').insert({ ...fields, kind: 'past' })
    return query.select(MEMORY_COLUMNS).single()
  }
  let withVisibility = true
  let withPoint = true
  let { data, error } = await write(withVisibility, withPoint)
  // Each missing column is one error. Drop that one and try the other.
  for (let i = 0; i < 2 && error; i++) {
    if (withVisibility && isVisibilityRejected(error)) withVisibility = false
    else if (withPoint && isMissingPointColumn(error)) withPoint = false
    else break
    ;({ data, error } = await write(withVisibility, withPoint))
  }
  if (error) throw error
  return data as unknown as MemoryRecord
}

function isMissingPointColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === 'PGRST204' || error.code === '42703') && (error.message?.includes('proposal_lat') || error.message?.includes('proposal_lng')))
}

/**
 * Every file this journal entry owns.
 *
 * The photograph rows name the pictures, including older keys that start with
 * the account id. A file under `m/<memory id>/` can also exist without a row —
 * an upload that never got its row — and that folder can be removed only
 * while the memory row still exists.
 */
async function pathsForMemory(supabase: LinkaSupabaseClient, memory: MemoryRecord): Promise<string[]> {
  const paths = new Set<string>()
  for (const photo of memory.memory_photos) {
    paths.add(photo.storage_path)
    paths.add(thumbPathOf(photo.storage_path))
  }
  const folder = `m/${memory.id}`
  const limit = 100
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await supabase.storage.from(BUCKET).list(folder, {
      limit,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    })
    if (error) throw error
    const files = data ?? []
    for (const file of files) {
      // A folder has no object id. A leading dot is the bucket's own placeholder.
      if (!file.id || !file.name || file.name.startsWith('.')) continue
      paths.add(`${folder}/${file.name}`)
    }
    if (files.length < limit) break
  }
  return [...paths]
}

/**
 * Delete a past journal entry and its photos. (A verified visit is not
 * deleted: the visit stays, and clearing its memory removes the words, the
 * mood and the photos.)
 *
 * Files go first. `remove` does not throw when Storage refuses: the refusal
 * is `error`, and the row has to stay so a retry can still reach `m/<id>/`.
 */
export async function deletePastMemory(memory: MemoryRecord): Promise<void> {
  if (memory.kind !== 'past') throw new Error('Only a journal entry can be deleted.')
  const supabase = await getSupabase()
  const paths = await pathsForMemory(supabase, memory)
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths)
    if (error) throw error
  }
  const { error } = await supabase.from('memories').delete().eq('id', memory.id)
  if (error) throw error
}

const signed = new Map<string, { url: string; expires: number }>()
const SIGNED_SECONDS = 60 * 60
// Signed URLs are private data too: dropped with the rest when the account changes.
onPrivateReset(() => signed.clear())

/** Short-lived URLs for private photos, reused until shortly before they expire. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now()
  const missing = paths.filter((path) => (signed.get(path)?.expires ?? 0) < now + 60_000)
  if (missing.length > 0) {
    const { data, error } = await (await getSupabase()).storage.from(BUCKET).createSignedUrls(missing, SIGNED_SECONDS)
    if (error) throw error
    for (const item of data) {
      if (item.path && item.signedUrl) signed.set(item.path, { url: item.signedUrl, expires: now + SIGNED_SECONDS * 1000 })
    }
  }
  return Object.fromEntries(paths.flatMap((path) => (signed.has(path) ? [[path, signed.get(path)!.url]] : [])))
}
