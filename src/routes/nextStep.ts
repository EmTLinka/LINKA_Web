import type { User } from '@supabase/supabase-js'

import { hasPassword } from '@/features/auth/api'
import { pendingReturn } from '@/features/auth/pendingReturn'
import { isProfileComplete, type Profile } from '@/features/onboarding/api'
import { pendingTouch, touchPath } from '@/features/touch/pendingTouch'

/**
 * Where an authenticated user belongs right now.
 *
 * A password comes first: an account created with a code is not finished
 * until it has one, so the next sign-in never needs a code. A failed profile
 * read deliberately routes to onboarding rather than home. Onboarding then
 * offers a retry and does not open the form, so the failure cannot be saved
 * over answers that are already there. Once the account is complete, a Touch
 * Point tapped before signing in takes precedence over Home — that is where
 * they were going — and after it, the page a guest was on when an action
 * there needed an account.
 */
export function nextStepFor(user: User, profile: Profile | null): string {
  if (!hasPassword(user)) return '/auth/password'
  if (!isProfileComplete(profile)) return '/onboarding'

  const pending = pendingTouch.read()
  if (pending) return touchPath(pending)
  return pendingReturn.read() ?? '/home'
}
