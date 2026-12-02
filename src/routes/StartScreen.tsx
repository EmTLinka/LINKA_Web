import { Navigate } from 'react-router-dom'

import LoadingScreen from '@/components/ui/LoadingScreen'
import { useAuth } from '@/features/auth/useAuth'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { nextStepFor } from '@/routes/nextStep'

/**
 * `/` — straight into LINKA, with no entrance animation.
 *
 * A guest goes to the map. A person with a session continues with
 * `nextStepFor` (an unfinished account, a Touch they were in the middle of,
 * or the page they left to sign in). Until the stored session is known it
 * waits on paper, so a signed-in visitor is never sent to the guest map.
 */
export default function StartScreen() {
  const { session, loading: authLoading } = useAuth()
  const { profile, loading: profileLoading } = useProfileContext()

  if (authLoading || (session && profileLoading)) return <LoadingScreen label="Opening LINKA" tone="paper" />
  return <Navigate to={session ? nextStepFor(session.user, profile) : '/home'} replace />
}
