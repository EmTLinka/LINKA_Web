import { Navigate } from 'react-router-dom'

import LoadingScreen from '@/components/ui/LoadingScreen'
import Screen from '@/components/ui/Screen'
import { isProfileComplete } from '@/features/onboarding/api'
import OnboardingScreen from '@/features/onboarding/screens/OnboardingScreen'
import { useProfileContext } from '@/features/onboarding/useProfileContext'
import { useAuthMessages } from '@/lib/i18n/authMessages'

/**
 * Connects the profile questions to the shared profile state.
 *
 * A failed read is not an empty profile. The form stays closed until the row
 * is known, so finishing cannot overwrite saved answers with null.
 */
export default function OnboardingRoute() {
  const { profile, loading, error, apply, reload } = useProfileContext()

  if (loading) {
    return <LoadingScreen label="Loading your profile" />
  }

  if (error) {
    return <ProfileReadFailed onRetry={reload} />
  }

  if (isProfileComplete(profile)) {
    return <Navigate to="/home" replace />
  }

  return <OnboardingScreen profile={profile} onSaved={apply} />
}

function ProfileReadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useAuthMessages()

  return (
    <Screen>
      <div role="alert" className="text-center">
        <p className="text-sm leading-relaxed text-sand-muted">{t.onboarding.loadFailed}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 min-h-11 text-sm text-sand underline decoration-sand/30 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-glow"
        >
          {t.onboarding.retry}
        </button>
      </div>
    </Screen>
  )
}
