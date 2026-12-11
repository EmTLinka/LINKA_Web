import { env } from '@/lib/env'
import { getSupabase } from '@/lib/supabase'

/**
 * Supabase Auth calls, kept out of presentation components.
 *
 * LINKA does not check a code or keep a password. Supabase Auth issues the
 * code, checks it, and hands back a session. Two ways in:
 *   - Email or phone: one 6-digit code. A new address starts an account; an
 *     existing one signs in. There is no password and no separate sign-up.
 *   - OAuth: Google or Apple. The provider is how they come back.
 */

export type Identity = { kind: 'email'; email: string } | { kind: 'phone'; phone: string }

/** Providers LINKA offers on the account screens. Each must be On in Auth. */
export type OAuthProvider = 'google' | 'apple'

/**
 * Send (or re-send) a 6-digit code.
 *
 * Supabase creates the account when the address is new, and signs in when it
 * already exists. The app does not keep a second path for that.
 */
export async function sendCode(identity: Identity): Promise<void> {
  const { auth } = await getSupabase()
  const { error } = await auth.signInWithOtp(
    identity.kind === 'email'
      ? { email: identity.email, options: { shouldCreateUser: true } }
      : { phone: identity.phone, options: { shouldCreateUser: true, channel: 'sms' } },
  )

  if (error) throw error
}

/**
 * Exchange a 6-digit code for a session. If the address already had an
 * account, this signs into that account — a second one is never created.
 */
export async function verifyCode(identity: Identity, token: string): Promise<void> {
  const { auth } = await getSupabase()
  const { error } = await auth.verifyOtp(
    identity.kind === 'email'
      ? { email: identity.email, token, type: 'email' }
      : { phone: identity.phone, token, type: 'sms' },
  )

  if (error) throw error
}

/**
 * Start a Google / Apple sign-in. The browser leaves LINKA; it comes back to
 * `/auth/signin` with a code that AuthProvider exchanges for a session.
 *
 * `redirectTo` must be listed under Auth → URL Configuration → Redirect URLs.
 */
export async function signInWithOAuth(provider: OAuthProvider): Promise<void> {
  const { auth } = await getSupabase()
  const { error } = await auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/auth/signin` },
  })

  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { auth } = await getSupabase()
  const { error } = await auth.signOut()

  if (error) throw error
}

export type AuthCapabilities = { email: boolean; phone: boolean; google: boolean; apple: boolean }

let capabilities: Promise<AuthCapabilities> | null = null

/**
 * Which sign-in methods the project has switched on, from Auth's public
 * settings endpoint. Phone needs an SMS provider configured in Supabase; until
 * it is, the phone option says so instead of pretending to send a code.
 */
export function fetchAuthCapabilities(): Promise<AuthCapabilities> {
  capabilities ??= fetch(`${env.supabaseUrl()}/auth/v1/settings`, {
    headers: { apikey: env.supabasePublishableKey() },
  })
    .then((response) => (response.ok ? response.json() : Promise.reject(response)))
    .then((settings: { external?: Record<string, boolean | undefined> }) => ({
      email: settings.external?.email !== false,
      phone: settings.external?.phone === true,
      google: settings.external?.google === true,
      apple: settings.external?.apple === true,
    }))
    .catch(() => {
      capabilities = null
      return { email: true, phone: false, google: false, apple: false }
    })

  return capabilities
}
