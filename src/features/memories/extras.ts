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

export type MemoryIdea = Pick<Tables<'memory_ideas'>, 'memory_id' | 'body' | 'share_consent'>

export async function fetchIdea(memoryId: string): Promise<MemoryIdea | null> {
  const { data, error } = await (await getSupabase()).from('memory_ideas').select('memory_id, body, share_consent').eq('memory_id', memoryId).maybeSingle()
  if (error) {
    if (isMissing(error)) return null
    throw error
  }
  return data
}

/** An empty idea is removed. Consent is only ever what was just chosen. */
export async function saveIdea(memoryId: string, body: string, consent: boolean): Promise<void> {
  const supabase = await getSupabase()
  const text = body.trim().slice(0, 500)
  if (!text) {
    const { error } = await supabase.from('memory_ideas').delete().eq('memory_id', memoryId)
    if (error && !isMissing(error)) throw error
    return
  }
  const updated = await supabase.from('memory_ideas').update({ body: text, share_consent: consent }).eq('memory_id', memoryId).select('memory_id')
  if (updated.error) throw updated.error
  if (updated.data.length > 0) return
  const { error } = await supabase.from('memory_ideas').insert({ memory_id: memoryId, body: text, share_consent: consent })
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
