/**
 * Every account screen — continue, verify, onboarding — in one chunk.
 * None of them is needed to draw the Door, so they stay off its critical path:
 * the chunk is fetched while the entrance plays, and at once when a URL opens
 * on one of them.
 */
export { default as ContinueScreen } from '@/features/auth/screens/ContinueScreen'
export { default as VerifyScreen } from '@/features/auth/screens/VerifyScreen'
export { default as OnboardingRoute } from '@/routes/OnboardingRoute'
