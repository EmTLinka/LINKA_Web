import { submitSuggestion, problemOf } from '@/features/community/api'
import {
  createEntry,
  removeMemoryPhoto,
  reorderPhotos,
  setCover,
  setSharing,
  updateEntry,
  uploadMemoryPhoto,
  type EntryInput,
  type MemoryPhotoRow,
  type MemoryRecord,
} from '@/features/memories/api'
import type { DraftPhoto, PlaceChoice } from '@/features/memories/editorDraft'
import { createUserPlace, linkSuggestion, saveIdea, type UserPlace } from '@/features/memories/extras'
import type { Mood } from '@/lib/i18n/journeyMessages'
import type { Locale } from '@/lib/i18n/locale'

/** A photograph in the editor: newly chosen on this device, or one already saved. */
export type EditorPhoto = ({ kind: 'new' } & DraftPhoto) | { kind: 'kept'; key: string; row: MemoryPhotoRow }

export type UploadState = 'waiting' | 'uploading' | 'done' | 'failed'

export type SaveRequest = {
  /** Null for a new entry (whose id is `memoryId`). */
  existing: MemoryRecord | null
  memoryId: string
  place: PlaceChoice
  /** The chosen place of one's own, when it already exists. */
  ownPlace: UserPlace | null
  /** A LINKA place's or own place's name, for the label kept with the entry. */
  placeName: string | null
  rememberedOn: string
  precision: 'day' | 'month' | 'year'
  note: string
  mood: Mood | null
  photos: readonly EditorPhoto[]
  coverKey: string | null
  removed: readonly MemoryPhotoRow[]
  idea: string
  ideaConsent: boolean
  /** Leave the idea as stored (it could not be loaded). */
  skipIdea: boolean
  share: boolean
  propose: boolean
  proposeReason: string
  area: string
  locale: Locale
}

export type SaveOutcome = {
  memory: MemoryRecord
  /** A place of one's own created by this save. */
  createdPlace: UserPlace | null
  failedPhotos: string[]
  ideaFailed: boolean
  shareFailed: boolean
  /** The memory is offered to its place and waits for review. */
  sharePending: boolean
  proposal: 'none' | 'sent' | 'failed' | 'limited'
}

function draftBlobs(photo: DraftPhoto) {
  const jpeg = (data: ArrayBuffer) => new Blob([data], { type: 'image/jpeg' })
  return { blob: jpeg(photo.data), thumb: photo.thumb ? jpeg(photo.thumb) : null, width: photo.width, height: photo.height }
}

/**
 * Save one entry, in an order that can always be run again:
 *
 *   place of one's own → the entry → removed photos → new photos → cover and
 *   order → idea → sharing → place proposal
 *
 * Every step is safe to repeat (ids and file names are chosen beforehand), so
 * "Try again" never makes a second entry or a second copy of a photo. The entry
 * is private until the last steps: it is offered to its place only once all its
 * photographs are up, and a proposal that fails never undoes the diary.
 */
export async function saveEntry(request: SaveRequest, onPhoto: (key: string, state: UploadState) => void): Promise<SaveOutcome> {
  const { existing, place, photos } = request

  let createdPlace: UserPlace | null = null
  let userPlaceId: string | null = place.kind === 'mine' ? place.id : null
  if (place.kind === 'new') {
    createdPlace = await createUserPlace({ id: place.id, name: place.name, lat: place.lat, lng: place.lng })
    userPlaceId = createdPlace.id
  }

  const input: EntryInput = {
    placeId: place.kind === 'linka' ? place.id : null,
    userPlaceId,
    placeLabel: place.kind === 'linka' || place.kind === 'pending' ? null : place.kind === 'label' || place.kind === 'new' ? place.name : request.placeName,
    rememberedOn: request.rememberedOn || null,
    precision: request.precision,
    note: request.note,
    mood: request.mood,
  }

  const wantShared = request.share && input.placeId !== null
  let shareFailed = false

  // Taking a shared entry back comes first, so nothing changes while still offered.
  if (existing?.visibility === 'public' && !wantShared) await setSharing(existing.id, false)

  let memory = existing ? await updateEntry(existing.id, input) : await createEntry(request.memoryId, input)

  for (const row of request.removed) {
    if (!memory.memory_photos.some((p) => p.id === row.id)) continue
    await removeMemoryPhoto(row)
    memory = { ...memory, memory_photos: memory.memory_photos.filter((p) => p.id !== row.id), cover_photo_id: memory.cover_photo_id === row.id ? null : memory.cover_photo_id }
  }

  const rows = new Map<string, MemoryPhotoRow>()
  const failedPhotos: string[] = []
  for (const [position, photo] of photos.entries()) {
    if (photo.kind === 'kept') {
      rows.set(photo.key, photo.row)
      continue
    }
    onPhoto(photo.key, 'uploading')
    try {
      const row = await uploadMemoryPhoto(memory, draftBlobs(photo), photo.key, position)
      rows.set(photo.key, row)
      memory = {
        ...memory,
        cover_photo_id: memory.cover_photo_id ?? row.id,
        memory_photos: [...memory.memory_photos.filter((p) => p.id !== row.id), row],
      }
      onPhoto(photo.key, 'done')
    } catch {
      failedPhotos.push(photo.key)
      onPhoto(photo.key, 'failed')
    }
  }

  const cover = (request.coverKey && rows.get(request.coverKey)) || rows.values().next().value
  if (cover && memory.cover_photo_id !== cover.id) {
    await setCover(memory, cover.id)
    memory = { ...memory, cover_photo_id: cover.id }
  }
  const ordered = photos.flatMap((p) => rows.get(p.key) ?? [])
  if (existing) await reorderPhotos(ordered).catch(() => {})

  let ideaFailed = false
  if (!request.skipIdea && (existing || request.idea.trim())) {
    await saveIdea(memory.id, request.idea).catch(() => (ideaFailed = true))
  }
  // Consent sends the idea alone, once, as an anonymous suggestion. The diary stays on the memory.
  const ideaText = request.idea.trim()
  const ideaPlaceName = (request.placeName ?? (place.kind === 'new' || place.kind === 'label' ? place.name : '')).trim()
  if (!existing && request.ideaConsent && ideaText && ideaPlaceName) {
    const point =
      place.kind === 'new' && place.lat !== null && place.lng !== null
        ? { lat: place.lat, lng: place.lng }
        : request.ownPlace && request.ownPlace.latitude !== null && request.ownPlace.longitude !== null
          ? { lat: request.ownPlace.latitude, lng: request.ownPlace.longitude }
          : null
    await submitSuggestion({
      name: ideaPlaceName,
      area: request.area.trim() || ideaPlaceName,
      reason: ideaText,
      referenceUrl: null,
      point,
      attribution: 'anonymous',
      locale: request.locale,
    }).catch(() => (ideaFailed = true))
  }

  // Only a new choice to share is sent. An entry already offered keeps the terms
  // it was offered on (older ones: photographs only, never the words), and the
  // database puts changed content back in review by itself.
  if (wantShared && memory.visibility !== 'public' && failedPhotos.length === 0) {
    try {
      const shared = await setSharing(memory.id, true)
      memory = { ...memory, visibility: shared.visibility, share_note: shared.share_note, review_status: shared.review_status }
    } catch {
      shareFailed = true
    }
  }

  let proposal: SaveOutcome['proposal'] = 'none'
  const own = createdPlace ?? request.ownPlace
  if (request.propose && own && !own.suggestion_id && own.latitude !== null && own.longitude !== null && failedPhotos.length === 0) {
    try {
      // The place's own position, never the proposer's; only their line about it, never the diary.
      const id = await submitSuggestion({
        name: own.name,
        area: request.area,
        reason: request.proposeReason,
        referenceUrl: null,
        point: { lat: own.latitude, lng: own.longitude },
        attribution: 'anonymous',
        locale: request.locale,
      })
      await linkSuggestion(own.id, id)
      if (createdPlace) createdPlace = { ...createdPlace, suggestion_id: id }
      proposal = 'sent'
    } catch (error) {
      proposal = problemOf(error) === 'rate_limited' ? 'limited' : 'failed'
    }
  }

  return {
    memory,
    createdPlace,
    failedPhotos,
    ideaFailed,
    shareFailed,
    sharePending: memory.visibility === 'public' && memory.review_status !== 'approved',
    proposal,
  }
}
