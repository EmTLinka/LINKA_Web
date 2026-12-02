import { onPrivateReset } from '@/data/store'
import { preparePhoto, randomName, thumbPathOf, type PreparedPhoto } from '@/features/memories/photos'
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
 *           themselves, with no visit. It can never colour the map, count as
 *           a verified place or reach analytics — the database gives it no
 *           visit and no way to gain one (`kind` is not updatable).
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
  | 'remembered_on'
  | 'date_precision'
  | 'visibility'
  | 'idea'
> & {
  /** A place of one's own (user_places). Absent until the add-memory migration is applied. */
  user_place_id?: string | null
  /** Shared memories: whether the words are offered too. */
  share_note?: boolean
  /** Shared memories: what LINKA decided. Only `approved` is shown to anyone else. */
  review_status?: string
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

export async function fetchMyMemories(): Promise<MemoryRecord[]> {
  const { data, error } = await (await getSupabase())
    .from('memories')
    .select(MEMORY_COLUMNS)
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
 * adds what the caller supplied: an empty note or no mood keeps what is there.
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
  input: { note: string; mood: Mood | null },
): Promise<SavedMemory> {
  const supabase = await getSupabase()
  let target = existing
  let fields: { note: string; mood: Mood | null; visibility: 'private' } = { ...input, visibility: 'private' }
  const write = (withMood: boolean, withVisibility: boolean) => {
    const values: { note: string | null; mood?: Mood | null; visibility?: 'private' } = {
      note: fields.note.trim() || null,
    }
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
  visibility: 'private' | 'public'
}

/**
 * Create or update a past journal entry. It is written with `kind = 'past'`
 * and no visit — the one shape the database accepts for it — so it can
 * never become verified presence.
 *
 * `visibility` is written as the caller asked. A rejected visibility write is
 * retried without that column, which leaves the stored value.
 */
export async function savePastMemory(existing: MemoryRecord | null, input: PastMemoryInput): Promise<MemoryRecord> {
  const supabase = await getSupabase()
  const write = (withVisibility: boolean) => {
    const fields: {
      place_id: string | null
      place_label: string | null
      remembered_on: string | null
      date_precision: PastMemoryInput['precision']
      note: string | null
      mood: Mood | null
      idea: string | null
      visibility?: MemoryVisibility
    } = {
      place_id: input.placeId,
      place_label: input.placeId ? null : input.placeLabel?.trim() || null,
      remembered_on: input.rememberedOn,
      date_precision: input.precision,
      note: input.note.trim() || null,
      mood: input.mood,
      idea: input.idea.trim() || null,
    }
    if (withVisibility) fields.visibility = input.visibility
    const query = existing
      ? supabase.from('memories').update(fields).eq('id', existing.id)
      : supabase.from('memories').insert({ ...fields, kind: 'past' })
    return query.select(MEMORY_COLUMNS).single()
  }
  let { data, error } = await write(true)
  // A rejected visibility write is omitted, so the stored value remains.
  if (isVisibilityRejected(error)) ({ data, error } = await write(false))
  if (error) throw error
  return data as unknown as MemoryRecord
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

// --- Added on UI-change: the memory editor, review and travellers ---

/** The object is there already: an earlier attempt sent it, then something later failed. */
function alreadyStored(error: { message?: string; statusCode?: string } | null): boolean {
  return Boolean(error && (error.statusCode === '409' || /already exists|duplicate/i.test(error.message ?? '')))
}

/**
 * Upload a photo this device has already prepared. `key` names the file, so
 * retrying after a failure reuses the same object and row instead of adding
 * a second copy.
 */
export async function uploadMemoryPhoto(
  memory: MemoryRecord,
  { blob, width, height, thumb }: PreparedPhoto,
  key: string,
  position: number,
): Promise<MemoryPhotoRow> {
  const supabase = await getSupabase()
  const path = `m/${memory.id}/${key}.jpg`

  const upload = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (upload.error && !alreadyStored(upload.error as { message?: string; statusCode?: string })) throw upload.error
  // The thumbnail is a convenience: without it, lists show the photo itself.
  if (thumb) await supabase.storage.from(BUCKET).upload(thumbPathOf(path), thumb, { contentType: 'image/jpeg', upsert: false }).catch(() => {})

  const { data, error } = await supabase
    .from('memory_photos')
    .insert({ memory_id: memory.id, storage_path: path, width, height, position })
    .select('id, storage_path, width, height, position')
    .single()
  if (error) {
    if (error.code === '23505') {
      const kept = await supabase.from('memory_photos').select('id, storage_path, width, height, position').eq('storage_path', path).single()
      if (kept.data) return kept.data
    }
    // Left in place on a network failure: the retry reuses it. A refusal (limit, policy) removes it.
    if (error.code) await supabase.storage.from(BUCKET).remove([path, thumbPathOf(path)])
    throw error
  }

  if (!memory.cover_photo_id) {
    await supabase.from('memories').update({ cover_photo_id: data.id }).eq('id', memory.id)
  }
  return data
}

/**
 * Delete one's own memory and its photographs. A verified visit's memory can be
 * deleted too — the visit itself stays, only what was written about it goes.
 */
export async function deleteMemory(memory: MemoryRecord): Promise<void> {
  const supabase = await getSupabase()
  const paths = memory.memory_photos.flatMap((p) => [p.storage_path, thumbPathOf(p.storage_path)])
  // Files first: the storage policy lets their owner delete `m/<memory id>/…`
  // only while the memory still exists. Afterwards nobody could.
  if (paths.length > 0) {
    const removed = await supabase.storage.from(BUCKET).remove(paths)
    if (removed.error) throw removed.error
  }
  const { error } = await supabase.from('memories').delete().eq('id', memory.id)
  if (error) throw error
}

export type EntryInput = {
  placeId: string | null
  userPlaceId: string | null
  placeLabel: string | null
  rememberedOn: string | null
  precision: 'day' | 'month' | 'year'
  note: string
  mood: Mood | null
}

function entryFields(input: EntryInput) {
  return {
    place_id: input.placeId,
    user_place_id: input.placeId ? null : input.userPlaceId,
    place_label: input.placeId ? null : input.placeLabel?.trim().slice(0, 120) || null,
    remembered_on: input.rememberedOn,
    date_precision: input.precision,
    note: input.note.trim() || null,
    mood: input.mood,
  }
}

/**
 * Create a journal entry with an id chosen by this device. Saving again after a
 * failure (or a double tap) updates that same row. Always private here: sharing
 * is set last, once the photographs are up (see setSharing).
 */
export async function createEntry(id: string, input: EntryInput): Promise<MemoryRecord> {
  const supabase = await getSupabase()
  const created = await supabase
    .from('memories')
    .insert({ id, kind: 'past', ...entryFields(input) })
    .select(MEMORY_COLUMNS)
    .single()
  if (!created.error) return created.data as unknown as MemoryRecord
  if (created.error.code !== '23505') throw created.error
  return updateEntry(id, input)
}

export async function updateEntry(id: string, input: EntryInput): Promise<MemoryRecord> {
  const { data, error } = await (await getSupabase())
    .from('memories')
    .update(entryFields(input))
    .eq('id', id)
    .select(MEMORY_COLUMNS)
    .single()
  if (error) throw error
  return data as unknown as MemoryRecord
}

/**
 * Offer a memory to its place (photographs, and the words too), or take it back.
 * Offering it only submits it: the database keeps it `pending` until LINKA has
 * looked. Errors are thrown — the caller must never claim it was shared.
 */
export async function setSharing(id: string, shared: boolean): Promise<MemoryRecord> {
  const { data, error } = await (await getSupabase())
    .from('memories')
    .update({ visibility: shared ? 'public' : 'private', share_note: shared })
    .eq('id', id)
    .select(MEMORY_COLUMNS)
    .single()
  if (error) throw error
  return data as unknown as MemoryRecord
}

/** A memory as a place shows it: no author, no date. */
export type TravellerMemory = { id: string; note: string | null; photos: MemoryPhotoRow[] }

export async function fetchTravellerMemories(placeId: string): Promise<TravellerMemory[]> {
  const { data, error } = await (await getSupabase()).rpc('place_traveller_memories', { p_place_id: placeId })
  if (error) {
    if (isMissing(error)) return []
    throw error
  }
  return (data ?? []).map((row) => ({ id: row.memory_id, note: row.note, photos: (row.photos ?? []) as unknown as MemoryPhotoRow[] }))
}

/** The add-memory migration is not on this database: the feature reads as empty rather than broken. */
export function isMissing(error: { code?: string } | null): boolean {
  return Boolean(error && ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(error.code ?? ''))
}

