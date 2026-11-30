import { getSupabase } from '@/lib/supabase'
import type { Database } from '@/types/database.types'

export type Profile = Database['public']['Tables']['profiles']['Row']

/** The subset of `public.profiles` this sprint writes. */
export type ProfileDraft = {
  displayName: string
  avatarUrl: string | null
  ageRange: string | null
  nationality: string | null
  gender: string | null
}

/**
 * Read the signed-in user's profile row.
 *
 * Returns `null` when no row exists yet — that is the normal state for someone
 * who has just verified their first code.
 */
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await (await getSupabase())
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    throw error
  }

  return data
}

/**
 * Create or update the signed-in user's profile.
 *
 * `id` is the auth user id, so RLS ("a user may only touch their own row")
 * is what makes this safe — the client never chooses whose profile it writes.
 * Upsert covers both cases because a row may already have been created by a
 * database trigger on sign-up.
 */
export async function saveProfile(userId: string, draft: ProfileDraft): Promise<Profile> {
  const { data, error } = await (await getSupabase())
    .from('profiles')
    .upsert(
      {
        id: userId,
        display_name: draft.displayName,
        avatar_url: draft.avatarUrl,
        age_range: draft.ageRange,
        nationality: draft.nationality,
        gender: draft.gender,
      },
      { onConflict: 'id' },
    )
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

/** Nicknames stay short enough to sit beside a place suggestion. */
export const DISPLAY_NAME_MAX = 40

/** Collapse whitespace and cap the length. Blank becomes an empty string. */
export function normalizeDisplayName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, DISPLAY_NAME_MAX)
}

/**
 * Store the nickname. The account cannot leave onboarding without one.
 * A blank name is refused, so the row is never saved as named with nothing.
 */
export async function saveDisplayName(userId: string, displayName: string): Promise<Profile> {
  const name = normalizeDisplayName(displayName)
  if (!name) {
    throw new Error('A nickname is required.')
  }

  const { data, error } = await (await getSupabase())
    .from('profiles')
    .upsert({ id: userId, display_name: name }, { onConflict: 'id' })
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

/**
 * Optional answers collected after the account exists.
 *
 * A prefecture is kept only for Japan. Finishing — including skipping every
 * question — asks the database to stamp `profile_details_completed_at` with
 * its own clock. The client cannot choose that time. Until the stamp exists
 * the account is unfinished, and the next sign-in returns here.
 */
export type ProfileDetails = {
  ageRange: string | null
  gender: string | null
  residenceCountry: string | null
  residencePrefecture: string | null
  travelFrequency: string | null
  household: string | null
}

export async function saveProfileDetails(userId: string, details: ProfileDetails): Promise<Profile> {
  const country = details.residenceCountry
  const supabase = await getSupabase()
  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        age_range: details.ageRange,
        gender: details.gender,
        residence_country: country,
        residence_prefecture: country === 'JP' ? details.residencePrefecture : null,
        travel_frequency: details.travelFrequency,
        household: details.household,
      },
      { onConflict: 'id' },
    )
    .select()
    .single()

  if (error) {
    throw error
  }

  const completed = await supabase.rpc('complete_profile_details')
  if (completed.error) {
    throw completed.error
  }
  if (!completed.data) {
    throw new Error('Could not record that the profile questions are finished.')
  }

  return { ...data, profile_details_completed_at: completed.data }
}

/**
 * The account may enter the map once it has a nickname and the profile
 * questions have been finished.
 *
 * Leaving partway through does not count: the next sign-in opens the same
 * page again. Skipping a question is still an answer — only reaching the end
 * records the questions as finished. A missing nickname sends the account
 * back until one is saved.
 */
export function isProfileComplete(profile: Profile | null): boolean {
  return Boolean(profile?.display_name?.trim() && profile?.profile_details_completed_at)
}

/** Remember the account's language, so every device starts in it. */
export async function savePreferredLocale(userId: string, locale: string): Promise<Profile> {
  const { data, error } = await (await getSupabase())
    .from('profiles')
    .update({ preferred_locale: locale })
    .eq('id', userId)
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

/** Me: the nickname and the short introduction. A blank nickname is refused, a blank introduction cleared. */
export async function saveProfileText(userId: string, input: { displayName: string; bio: string }): Promise<Profile> {
  const name = normalizeDisplayName(input.displayName)
  if (!name) throw new Error('A nickname is required.')
  const { data, error } = await (await getSupabase())
    .from('profiles')
    .update({ display_name: name, bio: input.bio.trim().slice(0, 300) || null })
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  return data
}
