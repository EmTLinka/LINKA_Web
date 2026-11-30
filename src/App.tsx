import { Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import AuthProvider from '@/features/auth/AuthProvider'
import DoorExperience from '@/features/door/DoorExperience'
import BrandRevealScreen from '@/features/entry/screens/BrandRevealScreen'
import EntryScreen from '@/features/entry/screens/EntryScreen'
import ProfileProvider from '@/features/onboarding/ProfileProvider'
import LocaleProvider from '@/lib/i18n/LocaleProvider'
import GuestOnly from '@/routes/GuestOnly'
import MemberOrGuest from '@/routes/MemberOrGuest'
import SurfaceSync from '@/routes/SurfaceSync'
import RequirePassword from '@/routes/RequirePassword'
import RequireSession from '@/routes/RequireSession'
import {
  AuthEntryScreen,
  EmergencyDemoScreen,
  ForgotPasswordScreen,
  OnboardingRoute,
  PasswordRoute,
  ResetPasswordScreen,
  SignInScreen,
  SignUpScreen,
  VerifyScreen,
  HomeScreen,
  MeScreen,
  MomentScreen,
  MomentsScreen,
  MyWorldPreviewScreen,
  MemoryEditorScreen,
  ReviewQueueScreen,
  PlaceScreen,
  Preview4CScreen,
  CommunityScreen,
  SuggestionScreen,
  SuggestionsScreen,
  SuggestPlaceScreen,
  TouchScreen,
  AddPlaceScreen,
} from '@/routes/lazyScreens'
import ReturnSync from '@/routes/ReturnSync'

/** The world's own surface while its chunk arrives — never a dark flash. */
const worldFallback = <div className="h-dvh bg-canvas" />
const pageFallback = <div className="h-dvh bg-paper-lit" />

/**
 * Real-world touch → door → the map. Creating an account or signing in happens
 * later, when an action needs one — never as the door's own next step.
 *
 * The Door is the universal entrance and therefore sits outside the guards: it
 * must render for signed-out and signed-in visitors alike. A guest leaves it
 * for the map. Someone who already has a session continues with `nextStepFor`.
 */
export default function App() {
  // Whatever the entrance, fetch My World once the first screen has settled.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1200))
    idle(() => {
      AuthEntryScreen.warm()
      HomeScreen.warm()
      MomentsScreen.warm()
      MeScreen.warm()
      // An expired unfinished entry is removed from this device.
      // Quietly: a navigation may cancel the request, and it runs again next time.
      import('@/features/memories/draft').then((m) => m.sweepDrafts()).catch(() => {})
    })
  }, [])

  return (
    <AuthProvider>
      <ProfileProvider>
        <LocaleProvider>
          <SurfaceSync />
          <ReturnSync />
          <Suspense fallback={pageFallback}>
            <Routes>
              <Route path="/" element={<DoorExperience />} />

              {/* A physical NFC tag's URL. Outside the guards: it shows the place
                  first and handles its own sign-in detour and return. */}
              <Route
                path="/t/:publicId"
                element={
                  <Suspense fallback={<div className="h-dvh bg-paper" />}>
                    <TouchScreen />
                  </Suspense>
                }
              />

              {/* The public page of a place: shared links and printed QR codes. Open to
                  everyone, signed in or not, and it never records anything. */}
              <Route
                path="/place/:slug"
                element={
                  <Suspense fallback={<div className="h-dvh bg-paper" />}>
                    <PlaceScreen />
                  </Suspense>
                }
              />

              <Route element={<GuestOnly />}>
                <Route path="/auth" element={<AuthEntryScreen />} />
                <Route path="/auth/signup" element={<SignUpScreen />} />
                <Route path="/auth/verify" element={<VerifyScreen />} />
                <Route path="/auth/signin" element={<SignInScreen />} />
                <Route path="/auth/forgot" element={<ForgotPasswordScreen />} />
              </Route>

              {/* The recovery link's session is read on arrival, so no guard may run first. */}
              <Route path="/auth/reset" element={<ResetPasswordScreen />} />

              <Route element={<RequireSession />}>
                <Route path="/auth/password" element={<PasswordRoute />} />

                <Route element={<RequirePassword />}>
                  <Route path="/onboarding" element={<OnboardingRoute />} />

                </Route>
              </Route>

              {/* Open to guests too: the public map and Community, and Moments / Me (which gate a guest). */}
              <Route element={<MemberOrGuest />}>
                <Route
                  path="/home"
                  element={
                    <Suspense fallback={worldFallback}>
                      <HomeScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/moments"
                  element={
                    <Suspense fallback={pageFallback}>
                      <MomentsScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/moments/:id"
                  element={
                    <Suspense fallback={pageFallback}>
                      <MomentScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/me"
                  element={
                    <Suspense fallback={pageFallback}>
                      <MeScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/moments/new"
                  element={
                    <Suspense fallback={pageFallback}>
                      <MemoryEditorScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/moments/:id/edit"
                  element={
                    <Suspense fallback={pageFallback}>
                      <MemoryEditorScreen />
                    </Suspense>
                  }
                />
                {/* The old entry to suggesting a place: now Community's own flow. */}
                <Route path="/me/suggest" element={<Navigate to="/community/suggest" replace />} />

                {/* Community: public to read; supporting and suggesting ask for an account. */}
                <Route
                  path="/community"
                  element={
                    <Suspense fallback={pageFallback}>
                      <CommunityScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/community/suggestions"
                  element={
                    <Suspense fallback={pageFallback}>
                      <SuggestionsScreen />
                    </Suspense>
                  }
                />
                <Route
                  path="/community/suggestions/:id"
                  element={
                    <Suspense fallback={pageFallback}>
                      <SuggestionScreen />
                    </Suspense>
                  }
                />
                {/* Visitor notes are no longer offered: a place has one way in, adding a memory.
                    The notes already written stay in the database. */}
                <Route path="/reviews" element={<Navigate to="/moments/new" replace />} />
                <Route
                  path="/community/suggest"
                  element={
                    <Suspense fallback={pageFallback}>
                      <SuggestPlaceScreen />
                    </Suspense>
                  }
                />
              </Route>

              {/* Sprint 1A entrance, kept reachable for visual comparison only. */}
              {/* Staff only. No link points here; the URL is typed. */}
              <Route
                path="/admin/review"
                element={
                  <Suspense fallback={pageFallback}>
                    <ReviewQueueScreen />
                  </Suspense>
                }
              />

              <Route
                path="/admin/addplaces"
                element={
                  <Suspense fallback={<div className="h-dvh bg-ink" />}>
                    <AddPlaceScreen />
                  </Suspense>
                }
              />

              <Route path="/legacy/entry" element={<EntryScreen />} />
              <Route path="/legacy/reveal" element={<BrandRevealScreen />} />

              {EmergencyDemoScreen && (
                <Route
                  path="/preview/emergency"
                  element={
                    <Suspense fallback={pageFallback}>
                      <EmergencyDemoScreen />
                    </Suspense>
                  }
                />
              )}

              {Preview4CScreen && (
                <Route
                  path="/preview/4c/*"
                  element={
                    <Suspense fallback={pageFallback}>
                      <Preview4CScreen />
                    </Suspense>
                  }
                />
              )}

              {MyWorldPreviewScreen && (
                <Route
                  path="/preview/my-world"
                  element={
                    <Suspense fallback={worldFallback}>
                      <MyWorldPreviewScreen />
                    </Suspense>
                  }
                />
              )}

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </LocaleProvider>
      </ProfileProvider>
    </AuthProvider>
  )
}
