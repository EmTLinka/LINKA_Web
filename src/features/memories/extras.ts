import { isMissing } from '@/features/memories/api'
import { getSupabase } from '@/lib/supabase'
import type { Tables } from '@/types/database.types'

/**
 * What sits beside a memory, each with its own rules:
 *
 *   user places  a person's own places — private (RLS)
 *   ideas        "one small idea for this place" — private unless its author
 *                agrees to have it passed on; never part of any public read
 *   reports      corrections and reports, read by staff only
 *   views        an anonymous daily count, kept apart from visits
 */

export type UserPlace = Pick<Tables<'user_places'>, 'id' | 'name' | 'latitude' | 'longitude' | 'suggestion_id'>

const PLACE_COLUMNS = 'id, name, latitude, longitude, suggestion_id'

export async function fetchMyPlaces(): Promise<UserPlace[]> {
  const { data, error } = await (await getSupabase()).from('user_places').select(PLACE_COLUMNS).order('created_at', { ascending: false })
  if (error) {
    if (isMissing(error)) return []
    throw error
  }
  return data
}

/** Idempotent on `id`, so a retried save never makes a second place. */
export async function createUserPlace(input: { id: string; name: string; lat: number | null; lng: number | null }): Promise<UserPlace> {
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('user_places')
    .insert({ id: input.id, name: input.name.trim().slice(0, 120), latitude: input.lat, longitude: input.lng })
    .select(PLACE_COLUMNS)
    .single()
  if (!error) return data
  if (error.code !== '23505') throw error
  const kept = await supabase.from('user_places').select(PLACE_COLUMNS).eq('id', input.id).single()
  if (kept.error) throw kept.error
  return kept.data
}

export async function linkSuggestion(userPlaceId: string, suggestionId: string): Promise<void> {
  const { error } = await (await getSupabase()).from('user_places').update({ suggestion_id: suggestionId }).eq('id', userPlaceId)
  if (error) throw error
}

/**
 * The small idea kept with a memory: memories.idea (his design, see
 * 20261201100000_memory_ideas.sql). Consent is not stored: agreeing to pass it
 * on sends an anonymous place suggestion when the entry is first saved.
 */
export type MemoryIdea = { memory_id: string; body: string; share_consent: boolean }

/** memories.idea allows 1–200 characters. */
export const IDEA_MAX = 200

export async function fetchIdea(memoryId: string): Promise<MemoryIdea | null> {
  const { data, error } = await (await getSupabase()).from('memories').select('id, idea').eq('id', memoryId).maybeSingle()
  if (error) throw error
  return data?.idea ? { memory_id: data.id, body: data.idea, share_consent: false } : null
}

/** An empty idea is stored as null. */
export async function saveIdea(memoryId: string, body: string): Promise<void> {
  const text = body.trim().slice(0, IDEA_MAX)
  const { error } = await (await getSupabase()).from('memories').update({ idea: text || null }).eq('id', memoryId)
  if (error) throw error
}

export type ReportKind = 'correction' | 'inappropriate' | 'other'

export async function fileReport(input: { kind: ReportKind; body: string; placeId: string | null; memoryId: string | null }): Promise<void> {
  const { error } = await (await getSupabase())
    .from('content_reports')
    .insert({ kind: input.kind, body: input.body.trim().slice(0, 1000), place_id: input.placeId, memory_id: input.memoryId })
  if (error) throw error
}

const viewed = new Set<string>()

/** Someone looked at a place's page: once per page load, never tied to an account, never a visit. */
export function recordPlaceView(placeId: string): void {
  if (viewed.has(placeId)) return
  viewed.add(placeId)
  void getSupabase()
    .then((supabase) => supabase.rpc('record_place_view', { p_place_id: placeId }))
    .then(undefined, () => {})
}
